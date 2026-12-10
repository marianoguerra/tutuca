// The tags of GTK views: a tag is a GType's name (`GtkButton`, `AdwHeaderBar`), attrs are the
// object's properties (camelCase, as gtkx names them), and `on` holds its signals by name
// (`clicked`, `notify::text`). `const { GtkBox, GtkButton } = gtk.tags`.
import { Dialect } from "tutuca";

export const GTK_NS = "gtk";
export const gtk = new Dialect("gtk", GTK_NS);
