// A shop: a catalog and a cart that can't see each other, and an order that something outside
// has to place. No DOM is touched here, and nothing here knows who answers what it asks.
import {
	$if,
	abstractPath,
	apply,
	component,
	field,
	html,
	index,
	infoOf,
	message,
	render,
	renderEach,
	Schema,
	send,
} from "../../dist/tutuca.full.js";
import * as asks from "./asks.js";

const money = (amount) => `$${amount}`;
// What a product says of itself when it is asked for, and a cart makes a line of.
const Asked = { id: Schema.String, name: Schema.String, price: Schema.Number };

export const productSpec = component({
	name: "Product",
	model: Schema.Struct({
		id: Schema.String,
		name: Schema.String,
		price: Schema.Number,
		// How many of it the cart has, as the cart last said.
		inCart: Schema.Number,
	}),
	messages: { add: {}, added: { quantity: Schema.Number }, clearCount: {} },
	notifies: { addToCart: Asked },
	queries: { priceText: Schema.String, isInCart: Schema.Boolean },
}).make({
	queries: {
		get priceText() {
			return money(this.price);
		},
		get isInCart() {
			return this.inCart > 0;
		},
	},
	on: {
		// A product doesn't know there is a cart. It says upwards that it was asked for.
		add: (draft, _args, context) => {
			context.notify(message("addToCart", { id: draft.id, name: draft.name, price: draft.price }));
		},
		// The reply, from whoever took it.
		added: (draft, args) => {
			draft.inCart = args.quantity;
		},
		// What the catalog forgets the cart's count with: pure, so the catalog applies it.
		clearCount: {
			pure: true,
			run: (draft) => {
				draft.inCart = 0;
			},
		},
	},
});

export const catalogSpec = component({
	name: "Catalog",
	model: Schema.Struct({ products: Schema.Array(Schema.Component(productSpec)) }),
	messages: { addAll: {}, clearCounts: {} },
}).make({
	on: {
		// Down, to each product it holds: a message per product, as if each "Add" was clicked.
		addAll: (draft, _args, context) => {
			draft.products.forEach((_product, at) => {
				context.sendAt(abstractPath(index("products", at)), message("add"));
			});
		},
		clearCounts: (draft) => {
			for (const product of draft.products) apply(product, "clearCount");
		},
	},
});

export const cartLineSpec = component({
	name: "CartLine",
	model: Schema.Struct({
		productId: Schema.String,
		name: Schema.String,
		price: Schema.Number,
		quantity: Schema.Number,
	}),
	messages: { addOne: {} },
	queries: { lineTotalText: Schema.String },
}).make({
	queries: {
		get lineTotalText() {
			return money(this.price * this.quantity);
		},
	},
	on: {
		// One more of it: pure, so the cart applies it.
		addOne: {
			pure: true,
			run: (draft) => {
				draft.quantity += 1;
			},
		},
	},
});

export const cartSpec = component({
	name: "Cart",
	model: Schema.Struct({
		lines: Schema.Array(Schema.Component(cartLineSpec)),
		// An order was asked for and its answer hasn't come.
		placing: Schema.Boolean.annotate({ "tutuca/sync": "none" }),
		lastOrder: Schema.String,
		orderedAt: Schema.String,
		error: Schema.String.annotate({ "tutuca/sync": "none" }),
	}),
	messages: { addLine: Asked, checkout: {} },
	notifies: { cartCleared: {}, orderPlaced: { number: Schema.String } },
	// The asks it uses: what each is asked with and answered with is held to what the ask says.
	uses: { placeOrder: asks.placeOrder, now: asks.now },
	queries: {
		total: Schema.Number,
		totalText: Schema.String,
		isEmpty: Schema.Boolean,
		cannotCheckout: Schema.Boolean,
	},
}).make({
	queries: {
		get total() {
			return this.lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
		},
		get totalText() {
			return money(this.total);
		},
		get isEmpty() {
			return this.lines.length === 0;
		},
		get cannotCheckout() {
			return this.isEmpty || this.placing;
		},
	},
	on: {
		addLine: (draft, args, context) => {
			const line = draft.lines.find((each) => each.productId === args.id);
			if (line === undefined) {
				// A new line, made in the cart's own scope.
				const { id: productId, name, price } = args;
				draft.lines.push(context.make(cartLineSpec, { productId, name, price, quantity: 1 }));
			} else apply(line, "addOne");
			// Back to whoever asked: the product, though the cart never heard of it.
			context.reply(message("added", { quantity: line === undefined ? 1 : line.quantity }));
		},
		// Placing an order is not something a cart can do. It asks; who answers depends on the
		// scope it was made in.
		checkout: (draft, _args, context) => {
			if (draft.cannotCheckout) return;
			draft.placing = true;
			draft.error = "";
			context.ask(asks.placeOrder, {
				total: draft.total,
				lines: draft.lines.map((line) => ({ id: line.productId, quantity: line.quantity })),
			});
		},
	},
	answers: {
		placeOrder: {
			ok: (draft, order, context) => {
				draft.placing = false;
				draft.lines = [];
				draft.lastOrder = order.number;
				context.ask(asks.now);
				context.notify(message("cartCleared"));
				// Nobody in the tree handles this one: it goes all the way up, to the host.
				context.notify(message("orderPlaced", { number: order.number }));
			},
			error: (draft, error) => {
				draft.placing = false;
				draft.error = error.message;
			},
			unhandled: (draft) => {
				draft.placing = false;
				draft.error = "Nobody here places orders";
			},
		},
		now: {
			ok: (draft, time) => {
				draft.orderedAt = String(time);
			},
		},
	},
});

const PRODUCTS = [
	{ id: "tea", name: "Tea", price: 4 },
	{ id: "coffee", name: "Coffee", price: 6 },
	{ id: "mug", name: "Mug", price: 9 },
];

export const shopSpec = component({
	name: "Shop",
	model: Schema.Struct({
		title: Schema.String,
		catalog: Schema.Component(catalogSpec),
		cart: Schema.Component(cartSpec),
	}),
	messages: { addToCart: Asked, cartCleared: {} },
}).make({
	// A new shop has its catalog and its cart already, each a default made in the shop's scope.
	// What it still wants is something to sell: the products, made in that scope too, so
	// everything in a shop asks where the shop asks.
	init: (draft, scope) => {
		draft.catalog.products = PRODUCTS.map((product) =>
			scope === null ? productSpec.make(product) : scope.make(productSpec, product),
		);
	},
	on: {
		// The shop is what the catalog and the cart have in common. It passes the product's
		// message on to the cart, still as the product's: the cart's reply goes to the product.
		addToCart: (_draft, args, context) => {
			context.forwardAt(abstractPath("cart"), message("addLine", args));
			context.stopNotification();
		},
		cartCleared: (_draft, _args, context) => {
			context.sendAt(abstractPath("catalog"), message("clearCounts"));
			context.stopNotification();
		},
	},
});

// Two shops, side by side.
export const shopPairSpec = component({
	name: "ShopPair",
	model: Schema.Struct({ left: Schema.Component(shopSpec), right: Schema.Component(shopSpec) }),
}).make();

export const shopSpecs = [productSpec, catalogSpec, cartLineSpec, cartSpec, shopSpec, shopPairSpec];

// What of a shop is worth storing: its title, and where it was made, as a ref ("Shop" for one
// made in the root scope, "demo/Shop" for one made in the scope `demo`). The ref is what makes
// it again in the same scope, so the shop that couldn't place orders still can't after a reload.
export const shopToSave = (shop) => ({
	ref: infoOf(shop).scope.refFor(shopSpec),
	title: shop.title,
});

// A stored shop, made again in the scope its ref names, found from any scope of the tree.
export const shopFromSaved = (scope, saved) => scope.makeRef(saved.ref, { title: saved.title });

const { section, div, h2, h3, p, ul, li, span, button } = html.tags;
const SUBHEAD = "text-xs font-semibold uppercase tracking-wide opacity-60";

export const defineShopViews = (target) => {
	target.define(productSpec, {
		main: li(
			{ class: "product flex items-center gap-2 py-1" },
			span({ class: "name flex-1" }, field("name")),
			span({ class: "price tabular-nums" }, field("priceText")),
			$if(
				field("isInCart"),
				span({ class: "in-cart badge badge-sm badge-ghost" }, "in cart: ", field("inCart")),
			),
			button({ class: "add-product btn btn-xs", on: { click: send("add") } }, "Add"),
		),
	});
	target.define(catalogSpec, {
		main: div(
			{ class: "catalog flex flex-col gap-1" },
			h3({ class: SUBHEAD }, "Catalog"),
			ul({}, renderEach("products")),
			button({ class: "add-all btn btn-sm self-start", on: { click: send("addAll") } }, "Add all"),
		),
	});
	target.define(cartLineSpec, {
		main: li(
			{ class: "line flex items-center gap-2 py-1" },
			span({ class: "name flex-1" }, field("name"), " × ", field("quantity")),
			span({ class: "price tabular-nums" }, field("lineTotalText")),
		),
	});
	target.define(cartSpec, {
		main: div(
			{ class: "cart mt-4 flex flex-col gap-1" },
			h3({ class: SUBHEAD }, "Cart"),
			$if(field("isEmpty"), p({ class: "empty text-sm opacity-60" }, "Nothing yet.")),
			ul({}, renderEach("lines")),
			p({ class: "cart-total font-semibold tabular-nums" }, "Total: ", field("totalText")),
			button(
				{
					class: "checkout btn btn-primary btn-sm self-start",
					disabled: field("cannotCheckout"),
					on: { click: send("checkout") },
				},
				$if(field("placing"), "Placing…", "Checkout"),
			),
			$if(
				field("lastOrder"),
				p(
					{ class: "order text-sm text-success" },
					"Order ",
					field("lastOrder"),
					" placed at ",
					field("orderedAt"),
				),
			),
			$if(field("error"), p({ class: "error text-sm text-error" }, field("error"))),
		),
	});
	target.define(shopSpec, {
		main: section(
			{ class: "shop card card-border bg-base-100" },
			div(
				{ class: "card-body gap-2" },
				h2({ class: "card-title" }, field("title")),
				render(abstractPath("catalog")),
				render(abstractPath("cart")),
			),
		),
	});
	target.define(shopPairSpec, {
		main: div(
			{ class: "shops grid gap-4 sm:grid-cols-2" },
			render(abstractPath("left")),
			render(abstractPath("right")),
		),
	});
};
