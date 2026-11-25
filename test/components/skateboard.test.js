import assert from "node:assert/strict";
import test from "node:test";
import { DECK_MESH, skateboardComponents, TRUCKS_MESH } from "../../components/skateboard/index.js";
import { Driver } from "../../src/testing/driver.js";
import { document, scopeWith, testGenericProperties } from "../helpers.js";

testGenericProperties(skateboardComponents, { numRuns: 25 });

const start = () =>
	new Driver({ root: scopeWith(skateboardComponents).components.Skateboard(), document });
const attr = (d, selector, name) => d.rootNode.querySelector(selector).getAttribute(name);

test("covered until the model, the deck picture and the assets have loaded, then fades", () => {
	const d = start();
	assert.ok(d.rootNode.querySelector("loading-icon"));
	assert.equal(attr(d, "#ui", "class"), "hidden");
	// What gltf-to-lume's lumetree event carries, sent as the event would.
	d.send("modelLoaded", [{ meshes: { [DECK_MESH]: [0.2, 0.8, 0.01] } }]);
	assert.equal(d.state.deckWidth, 0.2);
	assert.equal(attr(d, "#deck-projector", "size"), "0.8 0.2");
	d.answer("artLoaded", "ok", [true]);
	assert.equal(d.state.phase, "loading");
	d.answer("preload", "ok", [true]);
	assert.equal(d.state.phase, "revealing");
	assert.equal(attr(d, ".cover", "class"), "cover gone");
	assert.equal(attr(d, "#ui", "class"), "");
	d.answer("wait", "ok", [true]);
	assert.equal(d.rootNode.querySelector(".cover"), null);
	assert.deepEqual(d.problems, []);
});

test("a model without a deck says so", () => {
	const d = start();
	d.send("modelLoaded", [{ meshes: {} }]);
	assert.equal(d.state.phase, "failed");
	assert.match(d.rootNode.querySelector(".problem").textContent, /no deck/);
	assert.equal(d.rootNode.querySelector("loading-icon"), null);
});

test("picking a deck projects its picture; picking trucks paints them", () => {
	const d = start();
	d.click('button[value="montoya"]');
	assert.match(attr(d, "#deck-projector", "src"), /montoya/);
	assert.equal(attr(d, 'button[value="montoya"]', "aria-pressed"), "true");
	d.click('button[value="black"]');
	const trucks = d.rootNode.querySelector(`lume-mesh-props[select="#${TRUCKS_MESH}"]`);
	assert.equal(trucks.getAttribute("color"), "#000000");
	assert.equal(trucks.getAttribute("metalness"), "0");
	d.click('button[value="orange"]');
	assert.equal(trucks.getAttribute("metalness"), "1");
});

test("shift + pointer move slides the picture, a window's width a deck's width", () => {
	const d = start();
	d.send("modelLoaded", [{ meshes: { [DECK_MESH]: [0.2, 0.8, 0.01] } }]);
	d.send("resized", [1000, 800]);
	d.send("slideArt", [100, -50]);
	assert.equal(attr(d, "#deck-projector", "position"), `${0.1 * 0.2} ${-0.05 * 0.2} 0.3`);
	d.fire("pointermove", "#sceneContainer", { movementX: 100 });
	assert.equal(d.state.artX, 0.1, "no shift, no slide");
});

test("narrow windows put the camera further back", () => {
	const d = start();
	assert.equal(attr(d, "lume-camera-rig", "distance"), "800");
	d.send("resized", [600, 800]);
	assert.equal(attr(d, "lume-camera-rig", "distance"), "1200");
	d.send("panelResized", [300, 200]);
	const { style } = d.rootNode.querySelector("#sceneContainer");
	assert.equal(style.getPropertyValue("--ui-width"), "300px");
	assert.equal(style.getPropertyValue("--ui-height"), "200px");
});

test("the camera rig is grabbed and released by the primary pointer only", () => {
	const d = start();
	d.send("grab", [false]);
	assert.equal(d.state.grabbing, false);
	d.send("grab", [true]);
	assert.equal(attr(d, "#sceneContainer", "class"), "grabbing");
	d.send("release", [true]);
	assert.equal(d.state.grabbing, false);
});
