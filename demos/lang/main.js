import { langComponents, sample } from "../../components/lang/index.js";
import { demo } from "../shell/index.js";

export const start = (document = globalThis.document) =>
	demo("lang", {
		document,
		components: langComponents,
		make: (C) => C.Editor({ program: sample(C) }),
	});

if (globalThis.document?.getElementById("app")) start();
