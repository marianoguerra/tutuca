// @run {"entry": "Docs.make", "args": []}
// An empty [] takes its type from what is expected of it, unknown included.
export type Doc = { data: unknown; tags: string[] | null; parts: unknown[] };

function keep(v: unknown): unknown {
	return v;
}
function made(): Doc {
	return { data: [], tags: [], parts: [[], {}] };
}
export const Docs = {
	make(): Doc {
		const d = made();
		d.data = keep([]);
		return d;
	},
};
