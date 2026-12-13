const fs = require("node:fs");
const path = require("node:path");

exports.default = async function afterPackHook(context) {
  const appOutDir = context.appOutDir;
  console.log(`[afterPack] Copying node_modules standalone to in output: ${appOutDir}`);
  
  const srcNodeModules = path.resolve(__dirname, "..", "apps", ".next", "standalone", "node_modules");
  const dstNodeModules = path.join(appOutDir, "resources", "standalone", "node_modules");

  if (fs.existsSync(srcNodeModules)) {
    console.log(`[afterPack] Copying ${srcNodeModules} -> ${dstNodeModules}`);
    fs.cpSync(srcNodeModules, dstNodeModules, { recursive: true });
    console.log(`[afterPack] successfully Copying node_modules standalone.`);
  } else {
    console.warn(`[afterPack] Peringatan: ${srcNodeModules} not found!`);
  }
};
