'use strict';
// The island is the single source for HUD markup and CSS. Do not load the island scene on the mainland.
module.exports = function renderMainland(island, page) {
  return page.replace(/<!--hud:([a-z]+)-->/g, (_, k) => {
    const marker = '<!--shared:' + k + '-->';
    const parts = island.split(marker);
    if (parts.length !== 3) throw new Error('Expected one shared HUD block: ' + k);
    return parts[1];
  });
};
