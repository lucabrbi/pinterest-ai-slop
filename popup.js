const form = document.forms[0];

chrome.storage.sync.get(DEFAULTS).then(({ ai, ads }) => {
  form.elements.ai.value = ai;
  form.elements.ads.checked = ads;
});

form.addEventListener("change", () => {
  chrome.storage.sync.set({ ai: form.elements.ai.value, ads: form.elements.ads.checked });
});
