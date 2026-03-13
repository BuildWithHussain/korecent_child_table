/* =========================================================
   Move Child Table Icons – Global Implementation
   Scope: Only configured doctypes
   ========================================================= */

const MOVE_ICONS_GRID_CONFIG = {
	"Repair Order": [
		"flowers",
		"hardgoods"
	],

	"Financial Budget Sales BOM": [
		"sales_bom_items",
		"sales_bom_resources"
	],

	"Financial Budget Sales Order": [
		"items",
		"item_split_based_on_dates",
		"freight_table",
		"payment_schedule"
	],

	"Work Order": [
		"custom_so_details",
		"required_items"
	],

	"Sales BOM": [
		"sales_bom_items"
	],

	"Sales Invoice": [
		"items",
		"taxes",
		"payment_schedule",
		"custom_item_table"
	],

	"Purchase Invoice": [
		"items",
		"payment_schedule",
		"taxes",
		"tax_withheld_vouchers",
		"pricing_rules",
		"supplied_items",
		"advances",
		"advance_tax"
	],

	"Purchase Order": [
		"items",
		"taxes",
		"payment_schedule"
	],

	"Sales Order": [
		"items",
		"custom_purchase_order_item_split",
		"taxes",
		"custom_freight_table",
		"custom_siv",
		"payment_schedule"
	],

	"PDCS": [
		"farm_dry_case_materials",
		"dry_case_materials",
		"wet_case_materials",
		"farm_landed_costs",
		"fob_final_costs",
		"customer_pricings",
		"resources"
	],

	"Mixes": [
		"farm_hardgoods",
		"farm_flowers",
		"njmi_hardgoods",
		"njmi_flowers"
	],

	"Product Plan": [
		"comment",
		"items",
		"item_table",
	],

	"Payment Entry":[
		"references",
		"deductions",
		"taxes"
	],

	"Multi Payment Entry":[
		"references"
	],

	"Journal Entry":[
		"accounts"
	],

	"Purchase Receipt":[
		"items",
		"taxes",
		"pricing_rules",
		"supplied_items"
	],

	"Material Request":[
		"items"
	],

	"Stock Entry":[
		"items",
		"additional_costs"
	],
	
	"Production Plan":[
		"custom_item_type",
		"custom_exclude_customer",
		"sales_orders",
		"material_requests",
		"po_items",
		"prod_plan_references",
		"sub_assembly_items",
		"mr_items",
		"warehouses"
	],

	"Stock Reconciliation":[
		"items"
	],
};


Object.keys(MOVE_ICONS_GRID_CONFIG).forEach(doctype => {
	frappe.ui.form.on(doctype, {
		onload_post_render(frm) {
			init_grid_icons(frm);
		},
		refresh(frm) {
			init_grid_icons(frm);
		}
	});
});

function init_grid_icons(frm) {
	const child_tables = MOVE_ICONS_GRID_CONFIG[frm.doctype];
	if (!child_tables || frm.is_new()) return;

	frappe.after_ajax(() => {
		wait_for_grids(frm, child_tables);
	});
}

function wait_for_grids(frm, child_tables) {
	const grids = child_tables
		.map(f => frm.fields_dict[f]?.grid)
		.filter(Boolean);

	if (!grids.length) return;

	grids.forEach(grid => move_icons(frm, grid));
}

/* =========================================================
   ICONS MOVE LOGIC
   ========================================================= */

function move_icons(frm, grid) {
	// Prevent multiple observers
	if (grid.__icons_initialized) return;
	grid.__icons_initialized = true;

	let repositionScheduled = false;

	const observer = new MutationObserver(function (mutations) {
		const hasRelevantChanges = mutations.some(mutation =>
			mutation.type === 'childList' &&
			mutation.addedNodes.length > 0 &&
			$(mutation.addedNodes).filter('.grid-row').length > 0
		);

		if (hasRelevantChanges && !repositionScheduled) {
			repositionScheduled = true;
			requestAnimationFrame(() => {
				repositionIcons(frm, grid);
				repositionScheduled = false;
			});
		}
	});

	observer.observe(grid.wrapper[0], {
		childList: true,
		subtree: true
	});

	repositionIcons(frm, grid);
}

function repositionIcons(frm, grid) {
	const $unprocessedRows = grid.wrapper.find(".grid-row").not('.icons-moved');
	if (!$unprocessedRows.length) return;

	$unprocessedRows.each(function () {
		const $row = $(this);
		const $editBtnCol = $row.find(".btn-open-row").closest(".col");
		const $gearCol = $row
			.find(".grid-static-col.d-flex.justify-content-center[style*='cursor']")
			.first();

		if (!$editBtnCol.length && !$gearCol.length) {
			$row.addClass('icons-moved');
			return;
		}

		const $combined = $(
			'<div class="gear-icon col grid-static-col d-flex justify-content-center" style="cursor:pointer;"></div>'
		);

		if ($editBtnCol.length) $combined.append($editBtnCol.children());
		if ($gearCol.length) $combined.append($gearCol.children());

		$editBtnCol.remove();
		$gearCol.remove();

		$row.find(".row-check").after($combined);
		$row.addClass('icons-moved');
	});

	if (!grid.wrapper.data('gear-click-bound')) {
		grid.wrapper.on("click.gear", ".gear-icon a", function (e) {
			e.preventDefault();
			const rowIndex = $(this).closest(".grid-row").index();
			const rowInstance = grid.grid_rows[rowIndex]
			rowInstance.configure_dialog_for_columns_selector();
		});
		grid.wrapper.data('gear-click-bound', true);
	}
}
