// Puts the chosen settings on <html>; slop.css does the hiding from there,
// so changing the mode in the popup takes effect without a reload.
function apply({ ai, ads }) {
  document.documentElement.dataset.slopAi = ai;
  document.documentElement.dataset.slopAds = ads ? "remove" : "off";
}

const refresh = () => chrome.storage.sync.get(DEFAULTS).then(apply);

chrome.storage.onChanged.addListener(refresh);
refresh();
