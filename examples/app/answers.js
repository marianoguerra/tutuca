// Who answers what the components ask, where there is no server: a moment's wait stands for
// one. What a page and a terminal both give to makeScopes. Nothing here is the DOM's.
const after = (milliseconds, settle) =>
	new Promise((resolve, reject) => {
		setTimeout(() => settle(resolve, reject), milliseconds);
	});
let orders = 0;

// What there is to search. A short query takes longer than a long one, so the answers to what
// was typed first come back last; one that says "slow" takes longer than a search waits.
const CATALOG = [
	"Assam tea",
	"Darjeeling tea",
	"Earl Grey tea",
	"Green tea",
	"Jasmine tea",
	"Oolong tea",
	"Espresso",
	"Flat white",
	"Cold brew coffee",
	"Turkish coffee",
	"Teacake",
	"Coffee cake",
];
const search = ({ query }, { signal }) =>
	new Promise((resolve, reject) => {
		const milliseconds = query.includes("slow") ? 4000 : Math.max(150, 1100 - 200 * query.length);
		const timer = setTimeout(() => {
			const lower = query.toLowerCase();
			resolve({ query, matches: CATALOG.filter((item) => item.toLowerCase().includes(lower)) });
		}, milliseconds);
		// The search no longer wants this answer: stop working on it.
		signal.addEventListener("abort", () => {
			clearTimeout(timer);
			reject(signal.reason);
		});
	});
// What makeScopes takes: now, placeOrder, failOrder and search.
export const makeAnswers = () => ({
	search,
	now: () => new Date().toLocaleTimeString(),
	placeOrder: () =>
		after(700, (resolve) => {
			orders += 1;
			resolve({ number: `A-${orders}` });
		}),
	failOrder: () => after(700, (_resolve, reject) => reject(new Error("Out of stock"))),
});
