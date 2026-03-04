(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(root);
  } else {
    root.Quico = factory(root);
  }
})(typeof globalThis !== "undefined" ? globalThis : window, function (root) {
  "use strict";

  var defaults = {
    iconSize: 256,
    circleScale: 0.44,
    circleColor: "#ffffff",
    circleBorderWidth: 24,
    circleBorderColor: "#000000",
    textColor: "#000000",
    fontFamily: 'Roboto, "Helvetica Neue", Arial, sans-serif',
    fontWeight: 700,
    textScale: 0.56,
    loadRoboto: true
  };

  var settings = Object.assign({}, defaults);
  var observer = null;
  var rafQueued = false;
  var robotoPromise = null;
  var renderToken = 0;
  var lastChar = null;
  var ROBOTO_LINK_ID = "quico-roboto-font";

  function hasDocument() {
    return typeof document !== "undefined";
  }

  function firstGlyph(value) {
    if (!value) {
      return "";
    }

    var trimmed = String(value).trim();
    if (!trimmed) {
      return "";
    }

    return Array.from(trimmed)[0] || "";
  }

  function ensureRoboto() {
    if (!hasDocument() || !settings.loadRoboto) {
      return Promise.resolve();
    }

    if (robotoPromise) {
      return robotoPromise;
    }

    var head = document.head || document.getElementsByTagName("head")[0];
    if (!head) {
      return Promise.resolve();
    }

    var existing = document.getElementById(ROBOTO_LINK_ID);
    if (!existing) {
      var link = document.createElement("link");
      link.id = ROBOTO_LINK_ID;
      link.rel = "stylesheet";
      link.href = "https://fonts.googleapis.com/css2?family=Roboto:wght@700&display=swap";
      head.appendChild(link);
    }

    if (!document.fonts || typeof document.fonts.load !== "function") {
      robotoPromise = Promise.resolve();
      return robotoPromise;
    }

    robotoPromise = new Promise(function (resolve) {
      var settled = false;
      var timeoutId = setTimeout(function () {
        if (!settled) {
          settled = true;
          resolve();
        }
      }, 1200);

      document.fonts
        .load("700 72px Roboto")
        .then(function () {
          if (!settled) {
            settled = true;
            clearTimeout(timeoutId);
            resolve();
          }
        })
        .catch(function () {
          if (!settled) {
            settled = true;
            clearTimeout(timeoutId);
            resolve();
          }
        });
    });

    return robotoPromise;
  }

  function readTagCharacter() {
    if (!hasDocument()) {
      return "";
    }

    var tags = document.querySelectorAll("quico");
    if (!tags.length) {
      return "";
    }

    for (var i = 0; i < tags.length; i += 1) {
      var tag = tags[i];
      tag.hidden = true;
      tag.setAttribute("aria-hidden", "true");

      var glyph = firstGlyph(tag.textContent);
      if (glyph) {
        return glyph;
      }
    }

    return "";
  }

  function drawDataUrl(character) {
    var size = Math.max(16, Number(settings.iconSize) || defaults.iconSize);
    var canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;

    var ctx = canvas.getContext("2d");
    if (!ctx) {
      return "";
    }

    ctx.clearRect(0, 0, size, size);

    var center = size / 2;
    var radius = size * Number(settings.circleScale || defaults.circleScale);
    var borderWidth = Number(settings.circleBorderWidth);
    if (!Number.isFinite(borderWidth) || borderWidth < 0) {
      borderWidth = Number(defaults.circleBorderWidth);
    }

    ctx.beginPath();
    ctx.arc(center, center, radius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = settings.circleColor;
    ctx.fill();
    if (borderWidth > 0) {
      ctx.lineWidth = borderWidth;
      ctx.strokeStyle = settings.circleBorderColor;
      ctx.stroke();
    }

    ctx.fillStyle = settings.textColor;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    var fontSize = Math.round(size * Number(settings.textScale || defaults.textScale));
    ctx.font = settings.fontWeight + " " + fontSize + "px " + settings.fontFamily;
    var metrics = ctx.measureText(character);
    var left = Number.isFinite(metrics.actualBoundingBoxLeft) ? metrics.actualBoundingBoxLeft : 0;
    var right = Number.isFinite(metrics.actualBoundingBoxRight)
      ? metrics.actualBoundingBoxRight
      : metrics.width;
    var ascent = Number.isFinite(metrics.actualBoundingBoxAscent)
      ? metrics.actualBoundingBoxAscent
      : fontSize * 0.5;
    var descent = Number.isFinite(metrics.actualBoundingBoxDescent)
      ? metrics.actualBoundingBoxDescent
      : fontSize * 0.5;
    var textX = center + (left - right) / 2;
    var textY = center + (ascent - descent) / 2;
    ctx.fillText(character, textX, textY);

    return canvas.toDataURL("image/png");
  }

  function applyFavicon(dataUrl) {
    if (!hasDocument() || !dataUrl) {
      return false;
    }

    var head = document.head || document.getElementsByTagName("head")[0];
    if (!head) {
      return false;
    }

    var iconLink = head.querySelector('link[rel~="icon"][data-quico="true"]');
    if (!iconLink) {
      iconLink = head.querySelector('link[rel~="icon"]');
    }
    if (!iconLink) {
      iconLink = document.createElement("link");
      head.appendChild(iconLink);
    }

    iconLink.setAttribute("rel", "icon");
    iconLink.setAttribute("type", "image/png");
    iconLink.setAttribute("data-quico", "true");
    iconLink.setAttribute("href", dataUrl);
    return true;
  }

  function render(character, force) {
    var glyph = firstGlyph(character);
    if (!glyph) {
      return Promise.resolve(false);
    }

    if (!force && glyph === lastChar) {
      return Promise.resolve(true);
    }

    var currentToken = (renderToken += 1);
    return ensureRoboto()
      .catch(function () {
        return undefined;
      })
      .then(function () {
        if (currentToken !== renderToken) {
          return false;
        }

        var dataUrl = drawDataUrl(glyph);
        if (!dataUrl) {
          return false;
        }

        var applied = applyFavicon(dataUrl);
        if (applied) {
          lastChar = glyph;
        }
        return applied;
      });
  }

  function refresh(force) {
    var glyph = readTagCharacter();
    if (!glyph) {
      return Promise.resolve(false);
    }
    return render(glyph, Boolean(force));
  }

  function scheduleRefresh(force) {
    if (!hasDocument()) {
      return Promise.resolve(false);
    }

    if (typeof root.requestAnimationFrame !== "function") {
      return refresh(force);
    }

    if (rafQueued) {
      return Promise.resolve(false);
    }

    rafQueued = true;
    return new Promise(function (resolve) {
      root.requestAnimationFrame(function () {
        rafQueued = false;
        Promise.resolve(refresh(force)).then(resolve);
      });
    });
  }

  function mutationNeedsRefresh(mutations) {
    for (var i = 0; i < mutations.length; i += 1) {
      var mutation = mutations[i];
      if (mutation.type === "characterData") {
        if (isInsideQuico(mutation.target)) {
          return true;
        }
        continue;
      }

      if (mutation.type !== "childList") {
        continue;
      }

      if (
        mutation.target &&
        mutation.target.nodeType === 1 &&
        mutation.target.tagName &&
        mutation.target.tagName.toLowerCase() === "quico"
      ) {
        return true;
      }

      for (var n = 0; n < mutation.addedNodes.length; n += 1) {
        if (containsQuicoNode(mutation.addedNodes[n])) {
          return true;
        }
      }

      for (var r = 0; r < mutation.removedNodes.length; r += 1) {
        if (containsQuicoNode(mutation.removedNodes[r])) {
          return true;
        }
      }
    }

    return false;
  }

  function containsQuicoNode(node) {
    if (!node || node.nodeType !== 1) {
      return false;
    }

    if (node.tagName && node.tagName.toLowerCase() === "quico") {
      return true;
    }

    return typeof node.querySelector === "function" && Boolean(node.querySelector("quico"));
  }

  function isInsideQuico(node) {
    var current = node && node.nodeType === 3 ? node.parentElement : node;
    while (current && current.nodeType === 1) {
      if (current.tagName && current.tagName.toLowerCase() === "quico") {
        return true;
      }
      current = current.parentElement;
    }
    return false;
  }

  function start() {
    if (!hasDocument() || observer) {
      return;
    }

    var rootNode = document.documentElement || document.body;
    if (!rootNode || typeof MutationObserver === "undefined") {
      scheduleRefresh(true);
      return;
    }

    observer = new MutationObserver(function (mutations) {
      if (mutationNeedsRefresh(mutations)) {
        scheduleRefresh(false);
      }
    });

    observer.observe(rootNode, {
      childList: true,
      characterData: true,
      subtree: true
    });

    scheduleRefresh(true);
  }

  function stop() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
  }

  function configure(nextSettings) {
    if (!nextSettings || typeof nextSettings !== "object") {
      return Object.assign({}, settings);
    }

    Object.assign(settings, nextSettings);

    if (Object.prototype.hasOwnProperty.call(nextSettings, "loadRoboto")) {
      robotoPromise = settings.loadRoboto ? null : Promise.resolve();
    }

    return Object.assign({}, settings);
  }

  var api = {
    start: start,
    stop: stop,
    refresh: function () {
      return refresh(true);
    },
    set: function (character) {
      return render(character, true);
    },
    configure: configure,
    defaults: Object.assign({}, defaults)
  };

  if (hasDocument()) {
    if (document.readyState === "loading") {
      document.addEventListener(
        "DOMContentLoaded",
        function () {
          start();
        },
        { once: true }
      );
    } else {
      start();
    }
  }

  return api;
});
