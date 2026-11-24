// Picks an emoji by category or search, with the recently used first
// (components/thing-tracker/emoji-picker.js as a pure-tutuca module, with the palette of
// emoji.js and the text matching of model.js as its constants and helpers).

import {
	button,
	div,
	each,
	field,
	h3,
	input,
	label,
	p,
	send,
	targetValue,
	when,
} from "tutuca/view";
import type { EmojiPicker as EmojiPickerInterface } from "./panels/tag-editor.tutuca.ts";

export type Category =
	| "Common"
	| "Food & drink"
	| "Health"
	| "Activity"
	| "Rest"
	| "Mood"
	| "Focus"
	| "Home"
	| "Nature & pets"
	| "Places"
	| "Social"
	| "Money"
	| "Symbols";

export type Emoji = { char: string; name: string; category: string; keywords: string[] };

const EMOJI_CATEGORIES: Category[] = [
	"Food & drink",
	"Health",
	"Activity",
	"Rest",
	"Mood",
	"Focus",
	"Home",
	"Nature & pets",
	"Places",
	"Social",
	"Money",
	"Symbols",
];

/** The curated palette, [char, name, category, ...keywords]; anything else can be pasted. */
const EMOJI_ROWS: string[][] = [
	["💧", "Water", "Food & drink", "hydration", "drink", "droplet"],
	["☕", "Coffee", "Food & drink", "caffeine", "espresso", "drink"],
	["🍵", "Tea", "Food & drink", "green tea", "matcha", "drink"],
	["🥤", "Soft drink", "Food & drink", "soda", "cup", "straw"],
	["🧃", "Juice", "Food & drink", "box", "drink"],
	["🥛", "Milk", "Food & drink", "dairy", "glass"],
	["🍺", "Beer", "Food & drink", "alcohol", "pint", "pub"],
	["🍷", "Wine", "Food & drink", "alcohol", "glass"],
	["🥃", "Spirits", "Food & drink", "whisky", "alcohol", "tumbler"],
	["🍎", "Apple", "Food & drink", "fruit", "snack"],
	["🍌", "Banana", "Food & drink", "fruit", "snack"],
	["🍓", "Strawberry", "Food & drink", "fruit", "berry"],
	["🥑", "Avocado", "Food & drink", "fruit", "fat"],
	["🥦", "Broccoli", "Food & drink", "vegetable", "greens"],
	["🥕", "Carrot", "Food & drink", "vegetable"],
	["🥗", "Salad", "Food & drink", "greens", "healthy", "lunch"],
	["🍚", "Rice", "Food & drink", "grain", "bowl"],
	["🍞", "Bread", "Food & drink", "carbs", "toast"],
	["🥚", "Egg", "Food & drink", "protein", "breakfast"],
	["🍗", "Chicken", "Food & drink", "meat", "protein"],
	["🥩", "Meat", "Food & drink", "steak", "protein"],
	["🐟", "Fish", "Food & drink", "seafood", "protein"],
	["🍝", "Pasta", "Food & drink", "spaghetti", "dinner"],
	["🍕", "Pizza", "Food & drink", "takeaway", "dinner"],
	["🍔", "Burger", "Food & drink", "fast food", "takeaway"],
	["🌮", "Taco", "Food & drink", "mexican"],
	["🍜", "Noodles", "Food & drink", "ramen", "soup"],
	["🍲", "Stew", "Food & drink", "soup", "pot"],
	["🥣", "Cereal", "Food & drink", "breakfast", "bowl", "porridge"],
	["🍫", "Chocolate", "Food & drink", "sweet", "snack", "sugar"],
	["🍪", "Cookie", "Food & drink", "sweet", "snack", "biscuit"],
	["🍰", "Cake", "Food & drink", "sweet", "dessert"],
	["🍦", "Ice cream", "Food & drink", "sweet", "dessert"],
	["🍿", "Popcorn", "Food & drink", "snack", "cinema"],
	["🥜", "Nuts", "Food & drink", "snack", "peanut"],
	["🧂", "Salt", "Food & drink", "seasoning", "sodium"],
	["🍽️", "Meal", "Food & drink", "dinner", "plate", "eat"],
	["🥡", "Takeaway", "Food & drink", "takeout", "delivery"],
	["💊", "Medication", "Health", "pill", "meds", "medicine", "tablet"],
	["💉", "Injection", "Health", "shot", "vaccine", "insulin"],
	["🩺", "Check-up", "Health", "doctor", "stethoscope", "appointment"],
	["🌡️", "Temperature", "Health", "fever", "thermometer"],
	["🩹", "Bandage", "Health", "injury", "plaster", "wound"],
	["🦷", "Teeth", "Health", "dental", "brush", "floss"],
	["🤕", "Headache", "Health", "pain", "migraine", "hurt"],
	["🤒", "Sick", "Health", "ill", "fever", "unwell"],
	["🤧", "Sneeze", "Health", "cold", "allergy", "hayfever"],
	["😷", "Mask", "Health", "sick", "contagious"],
	["🫀", "Heart rate", "Health", "cardio", "pulse", "bp"],
	["🫁", "Breathing", "Health", "lungs", "breath", "asthma"],
	["🧠", "Mind", "Health", "brain", "mental", "therapy"],
	["🦴", "Bones", "Health", "joint", "skeleton"],
	["👁️", "Eyes", "Health", "vision", "sight", "optician"],
	["👂", "Ears", "Health", "hearing", "sound"],
	["🩸", "Blood", "Health", "period", "test", "glucose"],
	["⚖️", "Weight", "Health", "scale", "weigh"],
	["🧴", "Skincare", "Health", "lotion", "sunscreen", "cream"],
	["🚿", "Shower", "Health", "wash", "bath", "hygiene"],
	["🛁", "Bath", "Health", "soak", "wash"],
	["🪥", "Toothbrush", "Health", "brush", "dental", "hygiene"],
	["🏃", "Run", "Activity", "running", "jog", "cardio"],
	["🚶", "Walk", "Activity", "walking", "steps", "stroll"],
	["🥾", "Hike", "Activity", "hiking", "trail", "outdoors"],
	["🚴", "Cycle", "Activity", "bike", "cycling", "ride"],
	["🏊", "Swim", "Activity", "swimming", "pool", "laps"],
	["🏋️", "Gym", "Activity", "weights", "lifting", "strength"],
	["🧘", "Yoga", "Activity", "meditate", "stretch", "mindful"],
	["🤸", "Stretch", "Activity", "mobility", "flexibility", "warmup"],
	["⚽", "Football", "Activity", "soccer", "match", "sport"],
	["🏀", "Basketball", "Activity", "hoops", "sport"],
	["🎾", "Tennis", "Activity", "racket", "sport"],
	["🏐", "Volleyball", "Activity", "sport"],
	["🏓", "Table tennis", "Activity", "ping pong", "sport"],
	["🏸", "Badminton", "Activity", "racket", "sport"],
	["🧗", "Climb", "Activity", "climbing", "bouldering"],
	["⛷️", "Ski", "Activity", "skiing", "snow"],
	["🏄", "Surf", "Activity", "surfing", "waves"],
	["🛹", "Skate", "Activity", "skateboard"],
	["🥋", "Martial arts", "Activity", "judo", "karate", "bjj"],
	["🤾", "Handball", "Activity", "sport"],
	["🏹", "Archery", "Activity", "bow", "sport"],
	["⛳", "Golf", "Activity", "sport"],
	["🚣", "Rowing", "Activity", "boat", "erg"],
	["🧎", "Kneel", "Activity", "pray", "stretch"],
	["😴", "Sleep", "Rest", "asleep", "bedtime", "nap"],
	["🛏️", "Bed", "Rest", "bedtime", "sleep"],
	["🌙", "Night", "Rest", "moon", "evening", "bedtime"],
	["🌅", "Wake up", "Rest", "sunrise", "morning", "awake"],
	["⏰", "Alarm", "Rest", "wake", "clock", "morning"],
	["🥱", "Tired", "Rest", "yawn", "sleepy", "fatigue"],
	["💤", "Nap", "Rest", "doze", "snooze", "sleep"],
	["🛋️", "Rest", "Rest", "couch", "relax", "lounge"],
	["🧖", "Sauna", "Rest", "spa", "steam", "relax"],
	["🕯️", "Wind down", "Rest", "candle", "calm", "evening"],
	["🤩", "Great", "Mood", "excited", "amazing", "star"],
	["😊", "Happy", "Mood", "good", "smile", "content"],
	["🙂", "Okay", "Mood", "fine", "alright", "neutral"],
	["😐", "Meh", "Mood", "neutral", "flat", "indifferent"],
	["😔", "Low", "Mood", "sad", "down", "blue"],
	["😢", "Upset", "Mood", "crying", "tears", "sad"],
	["😠", "Angry", "Mood", "cross", "mad", "frustrated"],
	["😰", "Anxious", "Mood", "worried", "stress", "nervous"],
	["😌", "Calm", "Mood", "relieved", "peaceful", "relaxed"],
	["🥳", "Celebrate", "Mood", "party", "win", "milestone"],
	["😤", "Frustrated", "Mood", "annoyed", "steam"],
	["🫠", "Overwhelmed", "Mood", "melting", "burnout", "too much"],
	["🌫️", "Foggy", "Mood", "brain fog", "unfocused", "hazy"],
	["🙃", "Silly", "Mood", "upside down", "wry"],
	["😅", "Relieved", "Mood", "phew", "close call"],
	["🥰", "Loved", "Mood", "affection", "warm"],
	["😎", "Confident", "Mood", "cool", "good day"],
	["🤔", "Pensive", "Mood", "thinking", "unsure"],
	["🎯", "Deep work", "Focus", "focus", "target", "concentrate"],
	["💻", "Computer", "Focus", "laptop", "work", "coding"],
	["⌨️", "Typing", "Focus", "keyboard", "writing"],
	["📞", "Call", "Focus", "phone", "ring"],
	["📅", "Meeting", "Focus", "calendar", "appointment", "standup"],
	["📝", "Write", "Focus", "notes", "journal", "memo"],
	["📚", "Study", "Focus", "read", "books", "learn"],
	["📖", "Read", "Focus", "book", "reading", "chapter"],
	["🎓", "Course", "Focus", "learn", "class", "lecture"],
	["🗣️", "Language", "Focus", "practice", "speaking", "duolingo"],
	["🖥️", "Code", "Focus", "programming", "dev", "build"],
	["📊", "Review", "Focus", "chart", "analysis", "report"],
	["✅", "Done", "Focus", "task", "complete", "tick"],
	["🚫", "Distraction", "Focus", "blocked", "avoid", "no"],
	["⏱️", "Pomodoro", "Focus", "timer", "session", "stopwatch"],
	["⏸️", "Break", "Focus", "pause", "rest", "downtime"],
	["🎨", "Create", "Focus", "art", "draw", "design"],
	["🎸", "Practice", "Focus", "guitar", "instrument", "music"],
	["🎹", "Piano", "Focus", "keys", "instrument", "music"],
	["🎤", "Sing", "Focus", "voice", "karaoke", "music"],
	["📷", "Photo", "Focus", "camera", "shoot", "picture"],
	["🎬", "Film", "Focus", "video", "edit", "record"],
	["🧹", "Tidy", "Home", "clean", "sweep", "chores"],
	["🧽", "Clean", "Home", "scrub", "wipe", "chores"],
	["🧺", "Laundry", "Home", "washing", "clothes", "chores"],
	["👕", "Fold", "Home", "clothes", "laundry"],
	["🍴", "Dishes", "Home", "washing up", "kitchen", "chores"],
	["🗑️", "Bins", "Home", "trash", "rubbish", "garbage"],
	["♻️", "Recycling", "Home", "recycle", "bins"],
	["🪴", "Plants", "Home", "water plants", "garden", "houseplant"],
	["🌱", "Garden", "Home", "seedling", "grow", "plant"],
	["🛒", "Groceries", "Home", "shopping", "food shop", "supermarket"],
	["🔧", "Fix", "Home", "repair", "diy", "maintenance"],
	["🔨", "Build", "Home", "diy", "hammer", "project"],
	["🧰", "Maintenance", "Home", "toolbox", "diy", "service"],
	["🛠️", "Chore", "Home", "tools", "task", "diy"],
	["🪟", "Windows", "Home", "clean", "chores"],
	["🧻", "Restock", "Home", "supplies", "household", "refill"],
	["🐕", "Dog", "Nature & pets", "walk", "pet", "puppy"],
	["🐈", "Cat", "Nature & pets", "pet", "kitty"],
	["🐾", "Pet", "Nature & pets", "paws", "animal"],
	["🍖", "Pet food", "Nature & pets", "feed", "meal", "bowl"],
	["🏥", "Vet", "Nature & pets", "clinic", "appointment"],
	["✂️", "Groom", "Nature & pets", "trim", "brush", "clip"],
	["🐦", "Bird", "Nature & pets", "birds", "watching"],
	["🐠", "Fish tank", "Nature & pets", "aquarium", "pet"],
	["☀️", "Sunny", "Nature & pets", "sun", "weather", "clear"],
	["🌧️", "Rain", "Nature & pets", "weather", "wet"],
	["❄️", "Cold", "Nature & pets", "snow", "weather", "freeze"],
	["🌬️", "Wind", "Nature & pets", "weather", "breezy"],
	["🌊", "Sea", "Nature & pets", "ocean", "swim", "beach"],
	["🌳", "Outdoors", "Nature & pets", "tree", "park", "nature"],
	["🏔️", "Mountain", "Nature & pets", "hike", "peak", "outdoors"],
	["🔥", "Streak", "Nature & pets", "fire", "hot", "burn"],
	["🏠", "Home", "Places", "house", "in", "indoors"],
	["🏢", "Office", "Places", "work", "building", "commute"],
	["🚗", "Drive", "Places", "car", "commute", "trip"],
	["🚌", "Bus", "Places", "commute", "transit"],
	["🚆", "Train", "Places", "commute", "rail", "transit"],
	["✈️", "Flight", "Places", "plane", "travel", "trip"],
	["⛽", "Fuel", "Places", "petrol", "gas", "fill up"],
	["🅿️", "Parking", "Places", "park", "car"],
	["🛍️", "Shopping", "Places", "shops", "buy", "retail"],
	["🏪", "Shop", "Places", "store", "corner shop"],
	["🏟️", "Venue", "Places", "stadium", "match", "event"],
	["🏖️", "Beach", "Places", "holiday", "seaside"],
	["🎡", "Outing", "Places", "day out", "fun", "trip"],
	["⛪", "Service", "Places", "church", "worship", "faith"],
	["🏫", "School", "Places", "class", "pickup", "drop off"],
	["🧳", "Travel", "Places", "trip", "luggage", "packing"],
	["👋", "Met someone", "Social", "hello", "meet", "greet"],
	["💬", "Chat", "Social", "message", "text", "talk"],
	["📱", "Phone", "Social", "screen", "mobile", "scroll"],
	["👪", "Family", "Social", "kids", "relatives", "family time"],
	["👥", "Friends", "Social", "hangout", "social", "mates"],
	["🎉", "Party", "Social", "celebration", "event"],
	["🍻", "Drinks out", "Social", "pub", "bar", "social"],
	["🎲", "Games night", "Social", "board games", "play"],
	["🎮", "Gaming", "Social", "video games", "console", "play"],
	["📺", "TV", "Social", "watch", "series", "screen"],
	["🎧", "Podcast", "Social", "listen", "audio", "music"],
	["🎵", "Music", "Social", "listen", "song"],
	["🎥", "Cinema", "Social", "film", "movie"],
	["💌", "Wrote to", "Social", "letter", "email", "note"],
	["🫂", "Support", "Social", "hug", "comfort", "care"],
	["🙏", "Gratitude", "Social", "thanks", "grateful", "pray"],
	["💰", "Money", "Money", "cash", "savings", "funds"],
	["💸", "Spent", "Money", "expense", "outgoing", "purchase"],
	["💳", "Card", "Money", "payment", "spend", "debit"],
	["🧾", "Receipt", "Money", "bill", "expense", "invoice"],
	["🏦", "Bank", "Money", "banking", "transfer"],
	["📈", "Saved", "Money", "invest", "growth", "up"],
	["📉", "Loss", "Money", "down", "decline"],
	["🎁", "Gift", "Money", "present", "treat"],
	["🪙", "Small spend", "Money", "coin", "change"],
	["🛜", "Subscription", "Money", "recurring", "bill", "service"],
	["⭐", "Star", "Symbols", "favourite", "highlight", "good"],
	["❤️", "Love", "Symbols", "heart", "like"],
	["⚡", "Energy", "Symbols", "bolt", "quick", "power"],
	["🔔", "Reminder", "Symbols", "bell", "alert", "notify"],
	["📌", "Pin", "Symbols", "mark", "note"],
	["🏁", "Finished", "Symbols", "end", "complete", "flag"],
	["🔁", "Repeat", "Symbols", "again", "recurring", "loop"],
	["➕", "Add", "Symbols", "plus", "more", "increase"],
	["➖", "Subtract", "Symbols", "minus", "less", "decrease"],
	["❓", "Question", "Symbols", "unsure", "unknown", "query"],
	["❗", "Important", "Symbols", "alert", "urgent", "warning"],
	["🟢", "Good", "Symbols", "green", "yes", "positive"],
	["🟡", "Mixed", "Symbols", "yellow", "maybe", "middling"],
	["🔴", "Bad", "Symbols", "red", "no", "negative"],
	["🔵", "Note", "Symbols", "blue", "info", "neutral"],
	["🧿", "Other", "Symbols", "misc", "general"],
];
const EMOJI: Emoji[] = EMOJI_ROWS.map((r) => ({
	char: r[0] ?? "",
	name: r[1] ?? "",
	category: r[2] ?? "",
	keywords: r.slice(3),
}));

/** The first emoji of each category, its chip's icon. */
function iconOf(category: string): string {
	return EMOJI.find((e) => e.category === category)?.char ?? "";
}
const CATEGORY_ICONS: string[] = ["⭐"].concat(EMOJI_CATEGORIES.map((c) => iconOf(c)));
const COMMON: Category[] = ["Common"];
const CATEGORIES: Category[] = COMMON.concat(EMOJI_CATEGORIES);
const MAX_RESULTS = 300;
const MUTED = "text-base-content/60";
const CELL_ON = "emoji aspect-square rounded-md text-xl bg-primary/15 ring-2 ring-primary";
const CELL_OFF = "emoji aspect-square rounded-md text-xl hover:bg-base-200";
const CHIP_ON = "emoji size-9 rounded-lg text-lg bg-primary/20 ring-2 ring-primary";
const CHIP_OFF = "emoji size-9 rounded-lg text-lg hover:bg-base-200";

/** Accented Latin letters and what they read as without their marks: model.js's normalize
 * strips every diacritic (NFD, \p{Diacritic}), which pure-js can't; these are the common ones. */
const FOLDS: [string, string][] = [
	["à", "a"],
	["á", "a"],
	["â", "a"],
	["ã", "a"],
	["ä", "a"],
	["å", "a"],
	["ā", "a"],
	["ç", "c"],
	["č", "c"],
	["è", "e"],
	["é", "e"],
	["ê", "e"],
	["ë", "e"],
	["ē", "e"],
	["ì", "i"],
	["í", "i"],
	["î", "i"],
	["ï", "i"],
	["ñ", "n"],
	["ò", "o"],
	["ó", "o"],
	["ô", "o"],
	["õ", "o"],
	["ö", "o"],
	["ù", "u"],
	["ú", "u"],
	["û", "u"],
	["ü", "u"],
	["ý", "y"],
	["ÿ", "y"],
	["š", "s"],
	["ž", "z"],
];
/** Whitespace a term ends at, besides " " (model.js splits on /\s+/). */
const SPACES: string[] = ["\t", "\n", "\r", "\f", "\v", " "];

/** s lowercased, without the marks of its letters, trimmed. */
function normalize(s: string): string {
	return FOLDS.reduce((acc, [from, to]) => acc.replaceAll(from, to), s.toLowerCase()).trim();
}
/** The words of a query, normalized. */
function terms(q: string): string[] {
	const spaced = SPACES.reduce((acc, sp) => acc.replaceAll(sp, " "), normalize(q));
	return spaced.split(" ").filter((w) => w !== "");
}
/** a before b as localeCompare orders these names: by their letters, then lowercase first. */
function compareText(a: string, b: string): number {
	const la = a.toLowerCase();
	const lb = b.toLowerCase();
	if (la !== lb) return la < lb ? -1 : 1;
	if (a === b) return 0;
	return a < b ? 1 : -1;
}
/** How well e's name matches the first term. */
function scoreOf(e: Readonly<Emoji>, first: string): number {
	const name = normalize(e.name);
	const score = name === first ? 40 : name.startsWith(first) ? 30 : name.includes(first) ? 20 : 10;
	return score + 5;
}

export type Cell = { char: string; cls: string; name: string };
export type CategoryChip = { name: string; icon: string; cls: string };

export type EmojiPicker = {
	query: string;
	category: Category;
	value: string;
	recent: string[];
	paste: string;
	readonly isSearching: boolean;
	readonly categoryChips: CategoryChip[];
	readonly matches: Emoji[];
	readonly results: Cell[];
	readonly recentCells: Cell[];
	readonly showRecent: boolean;
	readonly isEmpty: boolean;
	readonly emptyText: string;
	readonly isCapped: boolean;
	readonly capText: string;
};
export interface EmojiPickerNotifies {
	emojiPicked(char: string): void;
}

export const EmojiPicker = {
	/** What the tag and thing editors hold it as. */
	implements: ["EmojiPicker"],
	meta: {
		"https://tutuca.dev/meta/classes": { classes: `${CELL_ON} ${CELL_OFF} ${CHIP_ON} ${CHIP_OFF}` },
	},
	defaults: { query: "", category: "Common", value: "", recent: [], paste: "" },
	constraints: { recent: { minLength: 0, maxLength: 16 } },
	queries: {
		get isSearching(): boolean {
			return this.query.trim() !== "";
		},
		get categoryChips(): CategoryChip[] {
			return CATEGORIES.map((name, i) => ({
				name,
				icon: CATEGORY_ICONS[i] ?? "",
				cls: name === this.category ? CHIP_ON : CHIP_OFF,
			}));
		},
		get matches(): Emoji[] {
			if (!this.isSearching) {
				return this.category === "Common"
					? EMOJI
					: EMOJI.filter((e) => e.category === this.category);
			}
			const qs = terms(this.query);
			const first = qs[0] ?? "";
			return EMOJI.filter((e) => {
				const hay = normalize([e.name, e.category].concat(e.keywords).join(" "));
				return qs.every((q) => hay.includes(q));
			})
				.map((e) => ({ e, score: scoreOf(e, first) }))
				.sort((a, b) => (b.score !== a.score ? b.score - a.score : compareText(a.e.name, b.e.name)))
				.map((r) => r.e);
		},
		get results(): Cell[] {
			return this.matches.slice(0, MAX_RESULTS).map((e) => ({
				char: e.char,
				cls: e.char === this.value ? CELL_ON : CELL_OFF,
				name: e.name,
			}));
		},
		get recentCells(): Cell[] {
			return this.recent.map((char) => ({
				char,
				cls: char === this.value ? CELL_ON : CELL_OFF,
				name: char,
			}));
		},
		get showRecent(): boolean {
			return !this.isSearching && this.recent.length > 0;
		},
		get isEmpty(): boolean {
			return this.matches.length === 0;
		},
		get emptyText(): string {
			return `Nothing matches “${this.query.trim()}”. Paste any emoji below instead.`;
		},
		get isCapped(): boolean {
			return this.matches.length > MAX_RESULTS;
		},
		get capText(): string {
			return `Showing ${MAX_RESULTS} of ${this.matches.length}. Keep typing to narrow it down.`;
		},
	},
	view: div(
		{ class: "flex min-h-0 max-h-[45vh] flex-col gap-3" },
		input({
			type: "search",
			class: "input input-sm w-full",
			placeholder: "Search emoji…",
			"aria-label": "Search emoji",
			value: field("query"),
			"on:input": send("setQuery", targetValue()),
		}),
		when(
			field("isSearching"),
			"",
			div(
				{ class: "flex flex-wrap justify-center gap-1" },
				each(
					field("categoryChips"),
					button(
						{
							class: field("cls"),
							title: field("name"),
							"aria-label": field("name"),
							value: field("name"),
							"on:click": send("setCategory", targetValue()),
						},
						field("icon"),
					),
				),
			),
		),
		when(
			field("showRecent"),
			div(
				{},
				h3({ class: `mb-1 text-xs ${MUTED}` }, "Recent"),
				div(
					{ class: "grid grid-cols-8 gap-1" },
					each(
						field("recentCells"),
						button(
							{
								class: field("cls"),
								title: field("name"),
								value: field("char"),
								"on:click": send("pick", targetValue()),
							},
							field("char"),
						),
					),
				),
			),
			"",
		),
		div(
			{ class: "min-h-0 flex-1 overflow-y-auto" },
			when(
				field("isEmpty"),
				p({ class: `py-4 text-center text-sm ${MUTED}` }, field("emptyText")),
				div(
					{ class: "grid grid-cols-8 gap-1" },
					each(
						field("results"),
						button(
							{
								class: field("cls"),
								title: field("name"),
								value: field("char"),
								"on:click": send("pick", targetValue()),
							},
							field("char"),
						),
					),
				),
			),
			when(
				field("isCapped"),
				p({ class: `py-2 text-center text-xs ${MUTED}` }, field("capText")),
				"",
			),
		),
		label(
			{ class: "flex items-center gap-2 text-sm" },
			"Or paste any emoji",
			input({
				class: "input input-sm w-20 text-center text-lg",
				maxlength: "16",
				placeholder: "🦆",
				"aria-label": "Paste an emoji",
				value: field("paste"),
				"on:input": send("pasted", targetValue()),
			}),
		),
	),
	on: {
		setQuery: {
			changes: ["query"],
			run(next, [query]: [string]) {
				next.query = query;
			},
		},
		setCategory: {
			changes: ["category"],
			run(next, [category]: [string]) {
				const known = CATEGORIES.find((c) => c === category);
				if (known !== undefined) next.category = known;
			},
		},
		pick: {
			changes: ["value", "recent"],
			run(next, [char]: [string], ctx) {
				if (char === "") return;
				next.value = char;
				next.recent = [char].concat(this.recent.filter((c) => c !== char)).slice(0, 16);
				ctx.notify("emojiPicked", [char]);
			},
		},
		pasted: {
			changes: ["paste", "value"],
			run(next, [text]: [string], ctx) {
				next.paste = text;
				const char = text.trim();
				if (char === "" || char.length > 16) return;
				next.value = char;
				ctx.notify("emojiPicked", [char]);
			},
		},
	},
};

export const register = { EmojiPicker: "EmojiPicker" };
