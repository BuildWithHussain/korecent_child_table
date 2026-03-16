/*
  Generic freeze-table configuration loader
  - Loads all enabled `Freeze Table Config` records at startup and caches
    them in `frappe.freeze_table_configs`.
  - Patches `frappe.ui.form.Form.prototype.onload` and `refresh` to apply
    freeze settings to child table fields for any doctype.

  Behavior:
  - Config records should contain: `parent_doctype`, `child_field`,
    `freeze_columns`, `enabled`.
  - `freeze_columns` value N means: first N columns are frozen where
    first two implicit columns are `row-check` and `row-index`, and the
    next (N-2) are data columns.
*/

(function() {
  frappe.freeze_table_configs = frappe.freeze_table_configs || {};

  function load_freeze_configs() {
    return frappe.call({
      method: 'frappe.client.get_list',
      args: {
        doctype: 'Freeze Table Config',
        filters: {
          enabled: 1
        },
        fields: ['parent_doctype', 'child_field', 'freeze_columns'],
        limit_page_length: 1000
      }
    }).then((r) => {
      frappe.freeze_table_configs = {};
      (r.message || []).forEach((cfg) => {
        if (!cfg.parent_doctype || !cfg.child_field) return;
        const key = `${cfg.parent_doctype}::${cfg.child_field}`;
        frappe.freeze_table_configs[key] = cint(cfg.freeze_columns || 0);
      });
      return frappe.freeze_table_configs;
    });
  }

  // initial load at start
  load_freeze_configs();

  // expose a reload helper
  frappe.freeze_table = frappe.freeze_table || {};
  frappe.freeze_table.reload_configs = load_freeze_configs;

  

  function apply_freeze_for_form(frm) {
    if (!frm || !frm.fields_dict) return;

    Object.keys(frm.fields_dict).forEach((fieldname) => {
      const field = frm.fields_dict[fieldname];
      if (!field || !field.df) return;
      // only apply to child table fields
      if (field.df.fieldtype !== 'Table') return;

      const key = `${frm.doctype}::${field.df.fieldname}`;
      const freeze = frappe.freeze_table_configs[key];
      if (!freeze || freeze <= 0) return;

      // set on df so new grids inherit it
      field.df.freeze_columns = cint(freeze);

      // update existing grid rows after a short timeout so DOM widths are stable
      const grid = field.grid;
      
      // grid.grid_rows may be populated asynchronously or rows may live under
      // grid.grid_rows_by_docname. Normalize to an array to avoid undefined.
      const getGridRows = () => {
        if (!grid) return [];
        if (Array.isArray(grid.grid_rows) && grid.grid_rows.length) return grid.grid_rows;
        if (grid.grid_rows_by_docname) return Object.values(grid.grid_rows_by_docname);
        return [];
      };

      const rows = getGridRows();
      if (rows && rows.length) {
        setTimeout(() => {
          rows.forEach((row) => {
            try {
              if (row.apply_freeze_columns) {
                row.apply_freeze_columns();
              }
            } catch (e) {
              // swallow; don't break other rows
              console.error('apply_freeze_columns error', e);
            }
          });
        }, 50);
      }
    });
  }

  // Patch Form prototype to automatically apply freeze settings
  const FormProto = frappe.ui && frappe.ui.form && frappe.ui.form.Form && frappe.ui.form.Form.prototype;
  if (FormProto) {
    const original_onload = FormProto.onload;
    FormProto.onload = function() {
      original_onload && original_onload.apply(this, arguments);
      try {
        apply_freeze_for_form(this);
      } catch (e) {
        console.error('freeze_table onload error', e);
      }
    };

    const original_refresh = FormProto.refresh;
    FormProto.refresh = function() {
      original_refresh && original_refresh.apply(this, arguments);
      try {
        setTimeout(() => {  
        apply_freeze_for_form(this);
        }, 50);
      } catch (e) {
        console.error('freeze_table refresh error', e);
      }
    };
  } else {
    // Fallback: also register a generic handler for Sales Order as previously
    frappe.ui.form.on('*', {
      onload: function(frm) {
        apply_freeze_for_form(frm);
      }
    });
  }
})();