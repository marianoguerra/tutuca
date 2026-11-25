// What a tutuca view can't say with Lume's elements, as two elements it can, and the asks the
// Skateboard makes. Browser only: it imports lume.
//
// <gltf-to-lume model="id" into="id">: once the <lume-gltf-model> with id model has loaded,
// turns its Three.js tree into Lume elements (threeToLume) in the element with id into, then
// fires a bubbling lumetree event, detail { meshes: { name: [x, y, z] } }, the meshes' sizes.
//
// <lume-mesh-props select="css selector" color metalness roughness texture-projectors>: sets
// those on the <lume-mesh>es select matches, now, when an attribute changes and when a lumetree
// event says there are new ones. Lume's material attributes are its meshes' own; this is for
// meshes no view rendered (the model's).
// biome-ignore lint/correctness/noUndeclaredDependencies: lume comes from the page's import map (demos/skateboard/index.html).
// biome-ignore lint/correctness/noUnresolvedImports: as above.
import { threeToLume } from "lume";

const defineOnce = (window, name, make) => {
	if (window.customElements.get(name) === undefined) window.customElements.define(name, make());
};

export const defineLumeBridge = (window = globalThis.window) => {
	const { document, HTMLElement, CustomEvent } = window;

	defineOnce(
		window,
		"gltf-to-lume",
		() =>
			class GltfToLume extends HTMLElement {
				connectedCallback() {
					this.style.display = "none";
					if (this.done) return;
					const tick = () => {
						if (!this.isConnected || this.done) return;
						const model = document.getElementById(this.getAttribute("model"));
						const into = document.getElementById(this.getAttribute("into"));
						const behavior = model?.behaviors?.get("gltf-model");
						if (into === null || behavior === undefined || !behavior.model) {
							window.requestAnimationFrame(tick);
							return;
						}
						this.done = true;
						// children[0] is the THREE.Group GLTFLoader loaded.
						const tree = threeToLume(model.three.children[0]);
						into.append(tree);
						const meshes = {};
						for (const mesh of [tree, ...tree.querySelectorAll("lume-mesh")]) {
							if (mesh.tagName !== "LUME-MESH" || mesh.id === "") continue;
							meshes[mesh.id] = [mesh.size.x, mesh.size.y, mesh.size.z];
						}
						this.dispatchEvent(new CustomEvent("lumetree", { bubbles: true, detail: { meshes } }));
					};
					tick();
				}
			},
	);

	const PROPS = ["select", "color", "metalness", "roughness", "texture-projectors"];
	defineOnce(
		window,
		"lume-mesh-props",
		() =>
			class LumeMeshProps extends HTMLElement {
				static observedAttributes = PROPS;
				constructor() {
					super();
					this.onTree = () => window.requestAnimationFrame(() => this.apply());
				}
				connectedCallback() {
					this.style.display = "none";
					document.addEventListener("lumetree", this.onTree);
					this.apply();
				}
				disconnectedCallback() {
					document.removeEventListener("lumetree", this.onTree);
				}
				attributeChangedCallback() {
					if (this.isConnected) this.apply();
				}
				apply() {
					const select = this.getAttribute("select");
					if (!select) return;
					const color = this.getAttribute("color");
					const metalness = this.getAttribute("metalness");
					const roughness = this.getAttribute("roughness");
					const projectors = this.getAttribute("texture-projectors");
					for (const mesh of document.querySelectorAll(select)) {
						if (mesh.tagName !== "LUME-MESH") continue;
						if (color !== null) mesh.color = color;
						if (metalness !== null) mesh.metalness = Number(metalness);
						if (roughness !== null) mesh.roughness = Number(roughness);
						if (projectors !== null) mesh.textureProjectors = projectors.split(/\s*,\s*/);
					}
				}
			},
	);
};

// The Skateboard's asks.
export const skateboardAskHandlers = (window = globalThis.window) => ({
	// Fetches every url, for the browser's cache; fails when one does.
	async preload(urls) {
		await Promise.all(
			urls.map(async (url) => {
				const response = await window.fetch(url);
				if (!response.ok) throw new Error(`${url}: ${response.status}`);
				await response.blob();
			}),
		);
		return true;
	},
	// Answers once the projected texture on the mesh selector matches has loaded. Lume has no
	// event for it yet (its own example polls the same uniform).
	artLoaded([selector]) {
		const started = window.performance.now();
		return new Promise((resolve, reject) => {
			const poll = () => {
				const mesh = window.document.querySelector(selector);
				if (mesh?.three?.material?.uniforms?.isTextureLoaded?.value) {
					window.setTimeout(() => resolve(true), 100); // a frame or so to draw it
					return;
				}
				if (window.performance.now() - started > 30000) reject(new Error("timed out"));
				else window.requestAnimationFrame(poll);
			};
			poll();
		});
	},
	wait: ([ms]) => new Promise((resolve) => window.setTimeout(() => resolve(true), ms)),
});
