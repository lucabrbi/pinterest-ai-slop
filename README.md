# AI Slop Remover for Pinterest

A Chrome extension that gets AI images and ads off Pinterest.

<img src="docs/popup.png" width="304" alt="The popup: Remove, Red screen or Show for AI pins, and a switch to remove ads">

- **Remove:** AI pins disappear and the pins below move up.
- **Red screen:** AI pins become a red block that says AI SLOP, in Helvetica.
- **Show:** AI pins are left alone.
- **Remove ads:** a separate switch for promoted pins.

Changes apply straight away, without a reload.

## Install

1. Download this repository (**Code → Download ZIP**) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the unzipped folder.
4. Reload any open Pinterest tabs.

Needs Chrome 111 or later.

## How it works

Pinterest gives every pin a media type, and some of those types mean AI. They are what puts the "AI modified" label on an opened pin. The extension reads that value in the feed. It also checks a pin's text for things like "Midjourney", "#aiart" or "made with AI", while leaving phrases like "no AI" alone.

Ads are found by Pinterest's own ad marker and by the "Sponsored" label in many languages.

## Privacy

Everything happens in your browser. The extension sends nothing anywhere, and its only permission is `storage`, to remember your settings.

## Limits

- AI images that Pinterest hasn't flagged, and that don't mention AI, still get through.
- An AI pin opened on its own page gets the red screen even in Remove mode.
- Pinterest changes its site often, so something may stop working until it's updated.

Not affiliated with Pinterest.
