(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  // F28 decides where a story dialog sits so it never hides the player: at the bottom of the Floor,
  // at the top, or below a Floor too short to show both. All boxes are in screen pixels.
  var EDGE_GAP = 16; // the same gap as #world-story-beat in styles.css

  function covers(side, floor, dialog, player, topGap) {
    if (player.right <= dialog.left || player.left >= dialog.right) return false;
    return side === 'top'
      ? player.top < floor.top + topGap + dialog.height
      : player.bottom > floor.top + floor.height - EDGE_GAP - dialog.height;
  }

  // boxes.topGap is the space to leave above a dialog at the top, if a bar is already there.
  // The current side is kept until it covers the player, so the dialog does not jump back and forth.
  function chooseSide(current, boxes) {
    var side = current === 'top' ? 'top' : 'bottom';
    var floor = boxes.floor;
    var player = boxes.player;
    var topGap = boxes.topGap || EDGE_GAP;
    if (!player || !floor.height) return side;
    var roomForBoth = topGap + EDGE_GAP + 2 * boxes.dialog.height + (player.bottom - player.top);
    if (floor.height < roomForBoth) return 'below';
    if (!covers(side, floor, boxes.dialog, player, topGap)) return side;
    return side === 'top' ? 'bottom' : 'top';
  }

  AIPE.DialogPlacement = { EDGE_GAP: EDGE_GAP, chooseSide: chooseSide };
  if (typeof module !== 'undefined' && module.exports) module.exports = AIPE.DialogPlacement;
})(typeof globalThis !== 'undefined' ? globalThis : window);
