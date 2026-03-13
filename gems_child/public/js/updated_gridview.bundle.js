import GridRow from './grid_row';
import Grid from './grid';

class Custom_GridRow extends GridRow {

    validate_columns_width() {
        let total_column_width = 0.0;

        this.selected_columns_for_grid.forEach((row) => {
            if (row.columns && row.columns > 0) {
                total_column_width += cint(row.columns);
            }
        });

        // if (total_column_width && total_column_width > 10) {
        // 	frappe.throw(__("The total column width cannot be more than 10."));
        // }
    }

    show_form() {
        super.show_form()

        $(this.grid.form_grid).removeClass("relative-important");
        this.grid.form_grid_container.addClass("grid-active-modal");
    }
    hide_form() {
        super.hide_form()

        $(this.grid.form_grid).addClass("relative-important");
        this.grid.form_grid_container.removeClass("grid-active-modal");
    }

    // Enhanced method to handle focus events for auto-scroll
    make_editable() {
        super.make_editable();

        // Add focus event listeners to all input fields in this row
        if (this.row) {
            this.row.find('input, select, textarea').on('focus', (e) => {
                this.grid.handle_cell_focus($(e.target));
            });
        }
    }
}


class Custom_Grid extends Grid {

    make() {
        let template = `
            <div class="grid-field">
                <label class="control-label">${__(this.df.label || "")}</label>
                <span class="help"></span>
                <p class="text-muted small grid-description"></p>
                <div class="grid-custom-buttons"></div>
                <div class="form-grid-container enhanced-grid-container">
                    <div class="form-grid">
                        <div class="grid-heading-row"></div>
                        <div class="grid-body">
                            <div class="rows"></div>
                            <div class="grid-empty text-center">
                                <img
                                    src="/assets/frappe/images/ui-states/grid-empty-state.svg"
                                    alt="Grid Empty State"
                                    class="grid-empty-illustration"
                                >
                                ${__("No Data")}
                            </div>
                        </div>
                    </div>
                    <input type="range" min="1" max="50" value="1" class="enhanced-slider">
                </div>
                <div class="small form-clickable-section grid-footer">
                    <div class="flex justify-between">
                        <div class="grid-buttons">
                            <button type="button" class="btn btn-xs btn-danger grid-remove-rows hidden"
                                data-action="delete_rows">
                                ${__("Delete")}
                            </button>
                            <button type="button" class="btn btn-xs btn-danger grid-remove-all-rows hidden"
                                data-action="delete_all_rows">
                                ${__("Delete All")}
                            </button>
                            <!-- hack to allow firefox include this in tabs -->
                            <button type="button" class="btn btn-xs btn-secondary grid-add-row">
                                ${__("Add Row")}
                            </button>
                            <button type="button" class="grid-add-multiple-rows btn btn-xs btn-secondary hidden">
                                ${__("Add Multiple")}</a>
                            </button>
                        </div>
                        <div class="grid-pagination">
                        </div>
                        <div class="grid-bulk-actions text-right">
                            <button type="button" class="grid-download btn btn-xs btn-secondary hidden">
                                ${__("Download")}
                            </button>
                            <button type="button" class="grid-upload btn btn-xs btn-secondary hidden">
                                ${__("Upload")}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;

        this.wrapper = $(template).appendTo(this.parent);
        $(this.parent).addClass("form-group");
        this.set_grid_description();
        this.set_doc_url();

        frappe.utils.bind_actions_with_object(this.wrapper, this);

        this.form_grid = this.wrapper.find(".form-grid");

        // enhance slider changes
        this.form_grid.addClass("relative-important");
        this.form_grid_container = this.wrapper.find(".form-grid-container");
        this.enhanced_slider = this.wrapper.find(".enhanced-slider");
        let me = this
        this.enhanced_slider.on("input", function (event) {
            const value = event.target.value;
            me.form_grid.css("left", `-${value}px`)
            me.setup_scrollable_width()
        })

        // Initialize auto-scroll functionality
        this.setup_auto_scroll();

        // Initialize mouse wheel and drag scrolling
        this.setup_mouse_scroll();
        this.setup_drag_scroll();

        this.setup_add_row();
        this.setup_grid_pagination();

        this.custom_buttons = {};
        this.grid_buttons = this.wrapper.find(".grid-buttons");
        this.grid_custom_buttons = this.wrapper.find(".grid-custom-buttons");
        this.remove_rows_button = this.grid_buttons.find(".grid-remove-rows");
        this.remove_all_rows_button = this.grid_buttons.find(".grid-remove-all-rows");

        this.setup_allow_bulk_edit();
        this.setup_check();
        if (this.df.on_setup) {
            this.df.on_setup(this);
        }

        // Sync height of container with grid to allow absolute positioning of grid
        if (this.form_grid && this.form_grid[0]) {
            const resizeObserver = new ResizeObserver(entries => {
                for (let entry of entries) {
                    this.form_grid_container.css('height', entry.contentRect.height + 'px');
                }
            });
            resizeObserver.observe(this.form_grid[0]);
        }
    }

    // Fixed method to setup mouse wheel scrolling with better vertical scroll support
    setup_mouse_scroll() {
        let me = this;

        // Add mouse wheel event listener to the grid container
        this.form_grid_container.on('wheel', function (e) {
            // Check if there are dropdown/autocomplete options visible
            if ($('.awesomplete ul[role="listbox"]:visible, .dropdown-menu:visible, .ui-autocomplete:visible').length > 0) {
                // Allow normal scrolling when dropdowns are open
                return;
            }

            // Check if horizontal scrolling is possible
            const maxScroll = parseInt(me.enhanced_slider.prop('max')) || 0;
            if (maxScroll <= 0) {
                // No horizontal scroll needed, allow normal vertical scroll
                return;
            }

            const originalEvent = e.originalEvent;
            let shouldPrevent = false;
            let newScroll;
            const currentScroll = Math.abs(parseInt(me.form_grid.css('left')) || 0);
            const scrollSpeed = 30;

            // Handle different scroll scenarios
            if (originalEvent.deltaX !== 0) {
                // Natural horizontal scroll (trackpad, horizontal mouse wheel)
                newScroll = currentScroll + originalEvent.deltaX;
                shouldPrevent = true;
            } else if (originalEvent.deltaY !== 0) {
                // Vertical scroll - only convert to horizontal if modifier keys are held
                if (e.shiftKey || e.ctrlKey) {
                    newScroll = currentScroll + (originalEvent.deltaY > 0 ? scrollSpeed : -scrollSpeed);
                    shouldPrevent = true;
                } else {
                    // Check if we're scrolling over the grid body and there's no vertical scrollable content
                    const target = $(e.target);
                    const isOverGridBody = target.closest('.form-grid, .grid-body, .rows').length > 0;
                    const hasVerticalScroll = me.has_vertical_scroll_in_area(target);

                    if (isOverGridBody && !hasVerticalScroll) {
                        // Convert vertical scroll to horizontal only if no vertical scroll is needed
                        newScroll = currentScroll + (originalEvent.deltaY > 0 ? scrollSpeed : -scrollSpeed);
                        shouldPrevent = true;
                    }
                    // Otherwise, allow normal vertical scrolling
                }
            }

            if (shouldPrevent && newScroll !== undefined) {
                e.preventDefault();
                e.stopPropagation();

                // Clamp the scroll value
                newScroll = Math.max(0, Math.min(newScroll, maxScroll));

                // Update grid position and slider
                me.form_grid.css("left", `-${newScroll}px`);
                me.enhanced_slider.val(newScroll);
            }
        });
    }

    // Helper method to check if there's vertical scrollable content in the area
    has_vertical_scroll_in_area(target) {
        // Check if the target or its parents have vertical scrollbars
        let element = target;
        while (element.length > 0 && !element.is('body')) {
            const el = element[0];
            if (el.scrollHeight > el.clientHeight) {
                // Check if it actually can scroll vertically
                const computedStyle = window.getComputedStyle(el);
                const overflowY = computedStyle.overflowY;
                if (overflowY === 'auto' || overflowY === 'scroll') {
                    return true;
                }
            }
            element = element.parent();
        }

        // Check for the main page scroll
        const body = document.body;
        const html = document.documentElement;
        const docHeight = Math.max(body.scrollHeight, body.offsetHeight, html.clientHeight, html.scrollHeight, html.offsetHeight);
        const winHeight = window.innerHeight;

        return docHeight > winHeight;
    }

    // Fixed method to setup drag scrolling with better text selection support
    setup_drag_scroll() {
        let me = this;
        let isDragging = false;
        let startX = 0;
        let startScrollLeft = 0;
        let hasMoved = false;
        let dragThreshold = 8;

        // Mouse down event
        this.form_grid_container.on('mousedown', function (e) {
            // Don't start drag if dropdown/autocomplete is visible
            if ($('.awesomplete ul[role="listbox"]:visible, .dropdown-menu:visible, .ui-autocomplete:visible').length > 0) {
                return;
            }

            // Only start drag if clicking on specific non-interactive elements
            const target = $(e.target);

            // Don't start drag on form controls, buttons, or their children
            if (target.is('input, select, textarea, button, a, .btn') ||
                target.closest('input, select, textarea, button, a, .btn').length > 0) {
                return;
            }

            // Don't start drag on editable areas or static areas with text content
            if (target.hasClass('static-area') || target.closest('.static-area').length > 0) {
                // Allow text selection in static areas
                return;
            }

            // Don't start drag on field areas that might contain selectable content
            if (target.hasClass('field-area') || target.closest('.field-area').length > 0) {
                return;
            }

            // Only allow drag on grid container background, row backgrounds, or column backgrounds
            if (!target.closest('.grid-body, .rows, .grid-row, .col').length > 0 ||
                target.closest('.static-area, .field-area').length > 0) {
                return;
            }

            // Check if we're clicking on empty space or row/column backgrounds
            const isEmptySpace = target.hasClass('grid-body') ||
                target.hasClass('rows') ||
                target.hasClass('grid-row') ||
                (target.hasClass('col') && target.children().length === 0);

            if (!isEmptySpace) {
                return;
            }

            isDragging = true;
            hasMoved = false;
            startX = e.pageX;
            startScrollLeft = Math.abs(parseInt(me.form_grid.css('left')) || 0);

            // Don't prevent default here to allow text selection to work
            // Only prevent it if we actually start dragging
        });

        // Mouse move event
        $(document).on('mousemove.grid-drag', function (e) {
            if (!isDragging) return;

            const deltaX = e.pageX - startX;
            const absDeltaX = Math.abs(deltaX);

            // Only start actual dragging after threshold is exceeded
            if (!hasMoved && absDeltaX > dragThreshold) {
                hasMoved = true;
                // Now prevent text selection since we're actually dragging
                me.form_grid_container.addClass('grid-dragging');
                // Prevent default behavior only when we start dragging
                e.preventDefault();
            }

            if (hasMoved) {
                const maxScroll = parseInt(me.enhanced_slider.prop('max')) || 0;
                let newScroll = startScrollLeft - deltaX;

                // Clamp the scroll value
                newScroll = Math.max(0, Math.min(newScroll, maxScroll));

                // Update grid position and slider
                me.form_grid.css("left", `-${newScroll}px`);
                me.enhanced_slider.val(newScroll);

                // Prevent default during dragging
                e.preventDefault();
            }
        });

        // Mouse up event
        $(document).on('mouseup.grid-drag', function (e) {
            if (isDragging) {
                isDragging = false;
                me.form_grid_container.removeClass('grid-dragging');
            }
        });

        // Mouse leave event (stop dragging if mouse leaves the container)
        this.form_grid_container.on('mouseleave', function (e) {
            if (isDragging) {
                isDragging = false;
                me.form_grid_container.removeClass('grid-dragging');
            }
        });

        // Add CSS for dragging cursor with improved selectors
        if (!$('#grid-drag-styles').length) {
            $('<style id="grid-drag-styles">')
                .text(`
                    .grid-dragging {
                        cursor: grabbing !important;
                        -webkit-user-select: none !important;
                        -moz-user-select: none !important;
                        -ms-user-select: none !important;
                        user-select: none !important;
                    }
                    .enhanced-grid-container .grid-body:hover,
                    .enhanced-grid-container .rows:hover {
                        cursor: grab;
                    }
                    /* Only disable pointer events on non-interactive elements during drag */
                    .enhanced-grid-container.grid-dragging .grid-body,
                    .enhanced-grid-container.grid-dragging .rows {
                        pointer-events: none !important;
                    }
                    /* Keep interactive elements functional */
                    .enhanced-grid-container.grid-dragging input,
                    .enhanced-grid-container.grid-dragging select,
                    .enhanced-grid-container.grid-dragging textarea,
                    .enhanced-grid-container.grid-dragging button,
                    .enhanced-grid-container.grid-dragging .btn,
                    .enhanced-grid-container.grid-dragging .static-area,
                    .enhanced-grid-container.grid-dragging .field-area {
                        pointer-events: auto !important;
                    }
                    /* Allow text selection in static areas */
                    .enhanced-grid-container .static-area {
                        -webkit-user-select: text !important;
                        -moz-user-select: text !important;
                        -ms-user-select: text !important;
                        user-select: text !important;
                    }
                    /* Ensure dropdowns/autocomplete are always visible and scrollable */
                    .awesomplete ul[role="listbox"],
                    .dropdown-menu,
                    .ui-autocomplete {
                        z-index: 9999 !important;
                        overflow-y: auto !important;
                        max-height: 200px !important;
                    }
                `)
                .appendTo('head');
        }
    }

    // New method to setup auto-scroll functionality
    setup_auto_scroll() {
        let me = this;

        // Listen for keydown events on the entire grid
        this.wrapper.on('keydown', function (e) {
            // Check if Tab key is pressed
            if (e.key === 'Tab') {
                setTimeout(() => {
                    me.handle_tab_navigation();
                }, 50); // Small delay to allow focus to move
            }
        });

        // Also listen for focus events on static cells (for clicking)
        this.wrapper.on('focus', '.static-area', function (e) {
            me.handle_cell_focus($(this));
        });

        // Listen for click events on static cells to handle editing
        this.wrapper.on('click', '.static-area', function (e) {
            setTimeout(() => {
                me.handle_tab_navigation();
            }, 100);
        });
    }

    // Handle tab navigation and auto-scroll
    handle_tab_navigation() {
        const activeElement = $(document.activeElement);

        // Check if the active element is within our grid
        if (activeElement.closest('.form-grid-container').length &&
            activeElement.closest('.form-grid-container')[0] === this.form_grid_container[0]) {

            this.handle_cell_focus(activeElement);
        }
    }

    // Handle cell focus and auto-scroll if needed
    handle_cell_focus(focusedElement) {
        if (!focusedElement || focusedElement.length === 0) return;

        // Find the cell column that contains this focused element
        let cell = focusedElement.closest('.col');
        if (!cell.length) {
            // If not in a cell, try to find the parent cell
            cell = focusedElement.closest('[data-fieldname]');
        }

        if (!cell.length) return;

        // Calculate if this cell is visible
        const cellOffset = cell.position();
        const cellWidth = cell.outerWidth();
        const containerWidth = this.form_grid_container.width();
        const currentScroll = Math.abs(parseInt(this.form_grid.css('left')) || 0);

        // Calculate cell's position relative to visible area
        const cellLeft = cellOffset.left - currentScroll;
        const cellRight = cellLeft + cellWidth;

        // Check if cell is outside visible area
        let needsScroll = false;
        let newScrollPosition = currentScroll;

        if (cellLeft < 0) {
            // Cell is hidden on the left, scroll left to show it
            newScrollPosition = currentScroll + cellLeft - 20; // 20px padding
            needsScroll = true;
        } else if (cellRight > containerWidth) {
            // Cell is hidden on the right, scroll right to show it
            newScrollPosition = currentScroll + (cellRight - containerWidth) + 20; // 20px padding
            needsScroll = true;
        }

        if (needsScroll) {
            // Ensure scroll position is within bounds
            const maxScroll = parseInt(this.enhanced_slider.prop('max')) || 0;
            newScrollPosition = Math.max(0, Math.min(newScrollPosition, maxScroll));

            // Animate the scroll
            this.animate_scroll_to(newScrollPosition);
        }
    }

    // Animate scroll to position
    animate_scroll_to(targetPosition) {
        const currentPosition = Math.abs(parseInt(this.form_grid.css('left')) || 0);
        const distance = targetPosition - currentPosition;
        const duration = 300; // milliseconds
        const startTime = Date.now();

        const animate = () => {
            const elapsed = Date.now() - startTime;
            const progress = Math.min(elapsed / duration, 1);

            // Easing function for smooth animation
            const easeProgress = 1 - Math.pow(1 - progress, 3);

            const newPosition = currentPosition + (distance * easeProgress);

            // Update grid position and slider
            this.form_grid.css("left", `-${newPosition}px`);
            this.enhanced_slider.val(newPosition);

            if (progress < 1) {
                requestAnimationFrame(animate);
            }
        };

        requestAnimationFrame(animate);
    }

    make_head() {
        if (this.prevent_build) return;

        // labels
        if (this.header_row) {
            $(this.parent).find(".grid-heading-row .grid-row").remove();
        }
        // implement custom class
        this.header_row = new Custom_GridRow({
            parent: $(this.parent).find(".grid-heading-row"),
            parent_df: this.df,
            docfields: this.docfields,
            frm: this.frm,
            grid: this,
            configure_columns: true,
        });
        // implement custom class
        this.header_search = new Custom_GridRow({
            parent: $(this.parent).find(".grid-heading-row"),
            parent_df: this.df,
            docfields: this.docfields,
            frm: this.frm,
            grid: this,
            show_search: true,
        });
        this.header_search.row.addClass("filter-row");
        if (this.header_search.show_search || this.header_search.show_search_row()) {
            $(this.parent).find(".grid-heading-row").addClass("with-filter");
        } else {
            $(this.parent).find(".grid-heading-row").removeClass("with-filter");
        }

        this.filter_applied && this.update_search_columns();
    }

    render_result_rows($rows, append_row) {
        let result_length = this.grid_pagination.get_result_length();
        let page_index = this.grid_pagination.page_index;
        let page_length = this.grid_pagination.page_length;
        if (!this.grid_rows) {
            return;
        }
        for (var ri = (page_index - 1) * page_length; ri < result_length; ri++) {
            var d = this.data[ri];
            if (!d) {
                return;
            }
            if (d.idx === undefined) {
                d.idx = ri + 1;
            }
            if (d.name === undefined) {
                d.name = "row " + d.idx;
            }
            let grid_row;
            if (this.grid_rows[ri] && !append_row) {
                grid_row = this.grid_rows[ri];
                grid_row.doc = d;
                grid_row.refresh();
            } else {
                // implement custom class
                grid_row = new Custom_GridRow({
                    parent: $rows,
                    parent_df: this.df,
                    docfields: this.docfields,
                    doc: d,
                    frm: this.frm,
                    grid: this,
                });
                this.grid_rows[ri] = grid_row;
            }

            this.grid_rows_by_docname[d.name] = grid_row;
        }

        // Setup focus events for newly rendered rows
        setTimeout(() => {
            this.setup_row_focus_events();
        }, 100);
    }

    // Setup focus events for all rows
    setup_row_focus_events() {
        let me = this;

        // Remove existing focus handlers to prevent duplicates
        this.wrapper.off('focus.autoscroll');
        this.wrapper.off('click.autoscroll');

        // Add focus event listeners to all input fields and static areas
        this.wrapper.on('focus.autoscroll', 'input, select, textarea, .static-area', function (e) {
            me.handle_cell_focus($(this));
        });

        // Handle clicks on static areas that might become editable
        this.wrapper.on('click.autoscroll', '.static-area', function (e) {
            setTimeout(() => {
                const activeElement = $(document.activeElement);
                if (activeElement.closest('.col')[0] === $(this).closest('.col')[0]) {
                    me.handle_cell_focus(activeElement);
                }
            }, 100);
        });
    }

    setup_visible_columns() {
        if (this.visible_columns && this.visible_columns.length > 0) return;

        this.user_defined_columns = [];
        this.setup_user_defined_columns();
        var total_colsize = 1,
            fields =
                this.user_defined_columns && this.user_defined_columns.length > 0
                    ? this.user_defined_columns
                    : this.editable_fields || this.docfields;

        this.visible_columns = [];

        for (var ci in fields) {
            var _df = fields[ci];

            // get docfield if from fieldname
            df =
                this.user_defined_columns && this.user_defined_columns.length > 0
                    ? _df
                    : this.fields_map[_df.fieldname];

            if (
                df &&
                !df.hidden &&
                (this.editable_fields || df.in_list_view) &&
                ((this.frm && this.frm.get_perm(df.permlevel, "read")) || !this.frm) &&
                !frappe.model.layout_fields.includes(df.fieldtype)
            ) {
                if (df.columns) {
                    df.colsize = df.columns;
                } else {
                    this.update_default_colsize(df);
                }

                // attach formatter on refresh
                if (
                    df.fieldtype == "Link" &&
                    !df.formatter &&
                    df.parent &&
                    frappe.meta.docfield_map[df.parent]
                ) {
                    const docfield = frappe.meta.docfield_map[df.parent][df.fieldname];
                    if (docfield && docfield.formatter) {
                        df.formatter = docfield.formatter;
                    }
                }

                total_colsize += df.colsize;
                if (total_colsize > 100) return false; // Increased limit to 20
                this.visible_columns.push([df, df.colsize]);
            }

        }

        // redistribute if total-col size is less than 12
        var passes = 0;
        while (total_colsize < 11 && passes < 12) { // Adjusted loop conditions
            for (var i in this.visible_columns) {
                var df = this.visible_columns[i][0];
                var colsize = this.visible_columns[i][1];
                if (colsize > 1 && colsize < 11 && frappe.model.is_non_std_field(df.fieldname)) {
                    if (
                        passes < 3 &&
                        ["Int", "Currency", "Float", "Check", "Percent"].indexOf(df.fieldtype) !==
                        -1
                    ) {
                        // don't increase col size of these fields in first 3 passes
                        continue;
                    }

                    this.visible_columns[i][1] += 1;
                    total_colsize++;
                }

                if (total_colsize > 10) break;
            }
            passes++;
        }

        // set width of scrollable area
        this.setup_scrollable_width()
        this.verify_overflow_columns_width()
    }

    setup_scrollable_width() {
        let width = 200
        this.visible_columns.forEach(column => {
            width += column[1] * 50 + 100
        });
        if (width > this.form_grid_container[0].clientWidth) {
            this.enhanced_slider.prop("max", width - this.form_grid_container[0].clientWidth)
            this.enhanced_slider.prop("style", "display:block")
        } else {
            this.form_grid.css("left", `0px`)
            this.enhanced_slider.prop("max", this.form_grid_container[0].clientWidth)
            this.enhanced_slider.prop("style", "display:none")
            this.enhanced_slider.prop("value", 0)
        }
    }

    verify_overflow_columns_width() {
        let width = 200
        this.visible_columns.forEach(column => {
            width += column[1] * 50 + 100
        });

        if (width > this.form_grid_container[0].clientWidth) {
            this.form_grid_container.addClass('enhanced-grid-container')
            this.enhanced_slider.prop("style", "display:block")
        } else {
            this.enhanced_slider.prop("style", "display:none")
            this.enhanced_slider.prop("value", 0)
        }
    }

    // Cleanup method for event handlers
    destroy() {
        // Remove global event handlers to prevent memory leaks
        $(document).off('mousemove.grid-drag');
        $(document).off('mouseup.grid-drag');

        if (super.destroy) {
            super.destroy();
        }
    }
}

frappe.ui.form.ControlTable = class CustomControlTable extends frappe.ui.form.ControlTable {
    make() {
        super.make();

        this.grid = new Custom_Grid({
            frm: this.frm,
            df: this.df,
            parent: this.wrapper,
            control: this,
        });
    }
};