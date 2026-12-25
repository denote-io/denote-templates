import { parsePluginManifest, type DenotePlugin } from "@denote/plugin-sdk";
import manifestJson from "../plugin.json";
import { activateTemplates } from "./plugin";

const plugin: DenotePlugin = {
  manifest: parsePluginManifest(manifestJson),
  activate: (context) => activateTemplates(context),
};

export default plugin;
