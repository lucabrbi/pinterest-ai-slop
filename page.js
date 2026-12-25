// Runs inside the page so it can read the pin data Pinterest already loaded.
// It only reads: nothing is sent anywhere and Pinterest's data isn't changed.
(() => {
  "use strict";

  // Pinterest's own media-type codes for AI. All but 15 are the ones it labels
  // "AI modified" when you open a pin; 15 is an AI image made from several pins.
  const AI_TYPES = new Set([11, 12, 15, 16, 17, 18]);

  // Catches pins Pinterest hasn't labelled but whose own text says it's AI.
  const AI_TEXT = new RegExp(
    [
      "\\bmid-?journey\\b",
      "\\bstable ?diffusion\\b",
      "\\bdall[-·• ]?e ?[23]\\b",
      "\\bnano ?banana\\b",
      "\\b(?:leonardo|niji|seaart|pixai|ideogram)[ .]?ai\\b",
      "\\bai[- ]?(?:generated|artwork|artist|girl|influencer)\\b",
      "\\bai[- ](?:art|images?|photos?|portraits?|illustrations?|made|created)\\b",
      "#ai(?:art|image|photo|portrait|illustration|creation|model|beauty)?s?(?![\\w-])",
      "\\b(?:generated|made|created) (?:with|by|using) (?:an? )?(?:ai|artificial intelligence)\\b",
    ].join("|"),
    "i",
  );
  // "no AI", "not AI-generated", "anti AI art"… is the opposite of a match.
  const NOT_AI = /\b(?:no|not|non|never|without|anti|against|stop|isn['’]?t|hate)[- #]+(?:an? )?(?:ai|midjourney)\b/i;

  const AI_SITES =
    /^(?:.+\.)?(?:midjourney\.com|civitai\.com|lexica\.art|openart\.ai|leonardo\.ai|ideogram\.ai|nightcafe\.studio|seaart\.ai|tensor\.art|pixai\.art|prompthero\.com|playground\.com|craiyon\.com)$/i;

  // The ad label in Pinterest's languages. It must be the element's whole text,
  // so a pin that merely mentions "sponsored" is left alone.
  const AD_LABEL =
    /^(?:sponsored|promoted|promoted by|ad|sponsorisé|sponsorisée|gesponsert|anzeige|gesponsord|patrocinado|promocionado|sponsorizzato|sponsorowane|sponsrad|sponsrat|sponset|sponsoreret|sponsoroitu|sponzorováno|szponzorált|sponsorizat|sponsorlu|χορηγούμενο|реклама|спонсорский|спонсоровано|広告|プロモーション|광고|스폰서|赞助内容|贊助內容|được tài trợ|bersponsor|ditaja|ได้รับการสนับสนุน|ممول|ממומן|प्रायोजित)$/i;
  // Pinterest hides invisible characters in the label to throw off filters.
  const INVISIBLE = /[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFE00-\uFE0F\uFEFF]/g;

  // Only pins laid out in the grid. Pinterest also plants an empty decoy "ad"
  // outside it to detect ad blockers; that one isn't visible, so leave it be.
  const GRID_ITEM = "[data-grid-item]:has(> [data-grid-item-idx])";
  const aiKeys = new Set(); // pin ids and image hashes known to be AI

  const imageHash = (url) => /i\.pinimg\.com\/.*\/([0-9a-f]{32})\./.exec(url || "")?.[1];

  function saysAI(...texts) {
    const text = texts.filter((t) => typeof t === "string").join("\n");
    return AI_TEXT.test(text) && !NOT_AI.test(text);
  }

  function isAIPin(pin) {
    const type = pin.digital_media_source_type ?? pin.digitalMediaSourceType;
    if (AI_TYPES.has(Number(type))) return true;
    if (AI_SITES.test(pin.domain || "")) return true;
    return saysAI(
      pin.title, pin.grid_title, pin.gridTitle, pin.description,
      pin.grid_description, pin.gridDescription, pin.closeup_description,
      pin.closeupDescription, pin.seo_alt_text, pin.seoAltText,
    );
  }

  const isAdPin = (pin) =>
    Boolean(pin.is_promoted || pin.isPromoted || pin.is_third_party_ad || pin.isThirdPartyAd);

  // ---- Learn which pins are AI from the data Pinterest loads ----

  function learn(value) {
    let found = false;
    const stack = [value];
    while (stack.length) {
      const node = stack.pop();
      if (!node || typeof node !== "object") continue;
      if ((node.type === "pin" || node.__typename === "Pin") && isAIPin(node)) {
        found = true;
        for (const id of [node.id, node.entityId, node.image_signature, node.imageSignature]) {
          if (id) aiKeys.add(String(id));
        }
        for (const key in node) {
          if (!key.startsWith("images")) continue;
          const image = node[key];
          const hash = imageHash(image?.url || image?.orig?.url || image?.["236x"]?.url);
          if (hash) aiKeys.add(hash);
        }
      }
      for (const key in node) stack.push(node[key]);
    }
    if (found) tagAll();
  }

  const PIN_URL = /\/(?:resource\/\w+\/get|graphql)\b/;

  function learnFromText(text) {
    if (!/"(?:Pin|pin)"/.test(text)) return;
    try {
      learn(JSON.parse(text));
    } catch {
      // Not JSON: nothing to learn from.
    }
  }

  const realFetch = window.fetch;
  window.fetch = async function (...args) {
    const response = await realFetch.apply(this, args);
    if (response.ok && PIN_URL.test(response.url)) {
      response.clone().text().then(learnFromText, () => {});
    }
    return response;
  };

  const realOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    if (PIN_URL.test(String(url))) {
      this.addEventListener("load", () => {
        if (this.responseType === "" || this.responseType === "text") learnFromText(this.responseText);
        else if (this.responseType === "json") learn(this.response);
      }, { once: true });
    }
    return realOpen.call(this, method, url, ...rest);
  };

  // The first screen of pins is written into the HTML.
  function learnFromPage() {
    for (const el of document.querySelectorAll("script[type='application/json']")) {
      learnFromText(el.textContent);
    }
    for (const el of document.querySelectorAll("script[data-relay-completed-request]")) {
      const text = el.textContent;
      learnFromText(text.slice(text.indexOf(", {") + 2, text.lastIndexOf(")")));
    }
  }

  // ---- Tag the pins on screen ----

  // The pin object React used to draw this grid item.
  function pinData(item) {
    const key = Object.keys(item).find((k) => k.startsWith("__reactFiber$"));
    let fiber = key && item[key];
    for (let i = 0; fiber && i < 6; i++, fiber = fiber.return) {
      const props = fiber.memoizedProps;
      const pin = props?.item ?? props?.data;
      if (pin && typeof pin === "object" && (pin.id || pin.entityId || pin.__id)) return pin;
    }
    return null;
  }

  function hasAdLabel(item) {
    if (item.querySelector('[data-test-id="pinrep-footer"] a[rel="nofollow"]')) return true;
    const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode.data.replace(INVISIBLE, "").trim();
      if (text && text.length < 30 && AD_LABEL.test(text)) return true;
    }
    return false;
  }

  function classify(item) {
    const pin = pinData(item);
    if ((pin && isAdPin(pin)) || hasAdLabel(item)) return "ad";
    if (pin && isAIPin(pin)) return "ai";
    if (pin && [pin.id, pin.entityId, pin.__id].some((id) => aiKeys.has(String(id)))) return "ai";

    const links = item.querySelectorAll('a[href*="/pin/"]');
    const ids = new Set(Array.from(links, (a) => /\/pin\/(?:[^/]*--)?(\w+)/.exec(a.getAttribute("href"))?.[1]));
    if ([...ids].some((id) => aiKeys.has(id))) return "ai";

    // Boards and other cards show several images, so only a card that is a
    // single pin is judged by its image or alt text.
    const images = item.querySelectorAll('img[src*="i.pinimg.com"]');
    const isPin = ids.size === 1 || item.querySelector('[data-test-id="gated-pin-rep"]');
    if (isPin && images.length) {
      if (aiKeys.has(imageHash(images[0].src)) || saysAI(images[0].alt)) return "ai";
    }
    return null;
  }

  function tag(item) {
    const verdict = classify(item);
    if (verdict === (item.dataset.slop ?? null)) return;
    if (verdict) item.dataset.slop = verdict;
    else delete item.dataset.slop;
  }

  // Pinterest prints "AI modified" on the image of an opened AI pin.
  const MAIN_IMAGE =
    '[data-test-id="pin-closeup-image"], [data-test-id="closeup-image"], [data-test-id="closeup-visual-container"], [data-test-id="closeup-body-image-container"]';

  function tagMainImage() {
    const covered = new Set();
    for (const label of document.querySelectorAll('[data-test-id="ai-generated-label"]')) {
      const image = label.closest(MAIN_IMAGE);
      if (image) covered.add(image);
    }
    for (const el of document.querySelectorAll("[data-slop-main]")) {
      if (!covered.has(el)) delete el.dataset.slopMain;
    }
    for (const el of covered) el.dataset.slopMain = "";
  }

  function tagAll() {
    document.querySelectorAll(GRID_ITEM).forEach(tag);
    tagMainImage();
  }

  // Runs before the browser paints, so AI pins don't flash up first. Grid items
  // get reused for other pins, hence watching links and images too.
  new MutationObserver((mutations) => {
    const items = new Set();
    for (const { type, target, addedNodes } of mutations) {
      const parent = target.nodeType === Node.ELEMENT_NODE && target.closest(GRID_ITEM);
      if (parent) items.add(parent);
      if (type !== "childList") continue;
      for (const node of addedNodes) {
        if (node.nodeType !== Node.ELEMENT_NODE) continue;
        if (node.matches(GRID_ITEM)) items.add(node);
        node.querySelectorAll(GRID_ITEM).forEach((item) => items.add(item));
      }
    }
    items.forEach(tag);
    tagMainImage();
  }).observe(document, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["href", "src", "alt"],
  });

  document.addEventListener("DOMContentLoaded", () => {
    learnFromPage();
    tagAll();
  });
})();
