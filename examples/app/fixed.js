// What the tests of the app are given in place of the world: answers that come at once and
// are the same each time, and todos kept from a visit before.

// What makeScopes takes. `search` is the test's to say: by default it finds nothing.
export const fixedAnswers = (search = ({ query }) => Promise.resolve({ query, matches: [] })) => ({
	now: () => "12:00",
	placeOrder: () => Promise.resolve({ number: "A-1" }),
	failOrder: () => Promise.reject(new Error("Out of stock")),
	search,
});

export const SAVED = [
	{ title: "milk", completed: false },
	{ title: "eggs", completed: true },
	{ title: "tea", completed: false },
];
