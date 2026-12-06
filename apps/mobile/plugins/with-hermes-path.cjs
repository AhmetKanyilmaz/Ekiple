const { withAppBuildGradle } = require("expo/config-plugins");

function patchHermesPath(contents) {
  if (contents.includes("// EKIPLE_WINDOWS_HERMES_PATH")) return contents;
  const pattern =
    /^(\s*)hermesCommand = (.+\.getParentFile\(\))\.getAbsolutePath\(\) \+ ("\/hermesc\/%OS-BIN%\/hermesc")\s*$/gm;
  const matches = [...contents.matchAll(pattern)];
  if (matches.length !== 1)
    throw new Error("Unsupported Android Hermes configuration");
  return contents.replace(
    pattern,
    (_line, indent, directory, suffix) =>
      `${indent}// EKIPLE_WINDOWS_HERMES_PATH\n${indent}hermesCommand = (org.gradle.internal.os.OperatingSystem.current().isWindows() ? new File(projectRoot).toPath().relativize(${directory}.toPath()).toString() : ${directory}.getAbsolutePath()) + ${suffix}`,
  );
}

module.exports = function withHermesPath(config) {
  return withAppBuildGradle(config, (result) => {
    if (result.modResults.language !== "groovy")
      throw new Error("Unsupported Gradle language");
    result.modResults.contents = patchHermesPath(result.modResults.contents);
    return result;
  });
};
module.exports.patchHermesPath = patchHermesPath;
