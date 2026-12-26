/** Waits until `check` gives something. */
exports.until = async (what, check, ms = 20_000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) {
    const found = await check();
    if (found) return found;
  }
  throw new Error(`Waited too long for ${what}`);
};
