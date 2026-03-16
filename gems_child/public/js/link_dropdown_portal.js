// This monkey-patches frappe.ui.form.ControlLink.setup_awesomeplete to portal the suggestion

function patch_link_dropdown_portal() {
	if (!window.frappe?.ui?.form?.ControlLink) return;
	const ControlLink = frappe.ui.form.ControlLink;

	// idempotent patch
	if (ControlLink.__gems_group_awesomplete_portal_patched) return;
	ControlLink.__gems_group_awesomplete_portal_patched = true;

	const original = ControlLink.prototype.setup_awesomeplete;
	if (typeof original !== "function") return;

	ControlLink.prototype.setup_awesomeplete = function (...args) {
		// run original setup first (creates this.awesomplete and binds core events)
		const out = original.apply(this, args);

		// avoid double-binding on the same instance
		if (this.__gems_group_portal_bound) return out;
		this.__gems_group_portal_bound = true;

		const me = this;

		const reposition_portal = () => {
			if (!me.__awesomplete_portal?.active) return;
			const portal = me.__awesomplete_portal;
			const ul = me.awesomplete?.ul;
			if (!portal?.container || !ul) return;

			const rect = me.input.getBoundingClientRect();
			portal.container.style.position = "fixed";
			portal.container.style.left = `${Math.round(rect.left)}px`;
			portal.container.style.top = `${Math.round(rect.bottom)}px`;
			portal.container.style.width = `${Math.round(rect.width)}px`;
			portal.container.style.zIndex = 10000;
		};

		const enable_portal = () => {
			const ul = me.awesomplete?.ul;
			if (!ul || me.__awesomplete_portal?.active) return;

			// Create a wrapper with the same class Frappe styles expect:
			// awesomeplete.scss styles `.awesomplete > [role="listbox"]`
			const container = document.createElement("div");
			container.className = "awesomplete gems-group-awesomplete-portal";

			me.__awesomplete_portal = {
				active: true,
				parent: ul.parentNode,
				nextSibling: ul.nextSibling,
				container,
				onScroll: reposition_portal,
				onResize: reposition_portal,
			};

			// Move the listbox into the wrapper, then to body
			container.appendChild(ul);
			document.body.appendChild(container);
			reposition_portal();

			window.addEventListener("scroll", me.__awesomplete_portal.onScroll, true);
			window.addEventListener("resize", me.__awesomplete_portal.onResize, true);
		};

		const disable_portal = () => {
			const ul = me.awesomplete?.ul;
			const portal = me.__awesomplete_portal;
			if (!ul || !portal?.active) return;

			window.removeEventListener("scroll", portal.onScroll, true);
			window.removeEventListener("resize", portal.onResize, true);

			// remove wrapper from DOM after restoring ul
			if (portal.container) {
				portal.container.style.position = "";
				portal.container.style.left = "";
				portal.container.style.top = "";
				portal.container.style.width = "";
				portal.container.style.zIndex = "";
			}

			// restore to original DOM position
			if (portal.parent) {
				if (portal.nextSibling && portal.nextSibling.parentNode === portal.parent) {
					portal.parent.insertBefore(ul, portal.nextSibling);
				} else {
					portal.parent.appendChild(ul);
				}
			}

			portal.container?.remove();
			me.__awesomplete_portal.active = false;
		};

		// bind portal to open/close
		me.$input?.on("awesomplete-open.gems-group-portal", enable_portal);
		me.$input?.on("awesomplete-close.gems-group-portal", disable_portal);

		return out;
	};
}

// Patch now, and also after desk is ready (covers late loads)
patch_link_dropdown_portal();
document.addEventListener("DOMContentLoaded", patch_link_dropdown_portal);

