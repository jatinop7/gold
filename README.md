# Aurum & Co. — Gold Jewellery Marketplace

A standalone Flask demo storefront with a warm editorial look, a sample gold jewellery catalogue, interactive 3D product views, and a session-backed shopping bag and wishlist. It uses original generated campaign and catalogue images stored locally in `static/images`.

Every product detail page has a locally stored six-angle photo turntable with smooth crossfades, drag, zoom and reset controls, plus a separate interactive Three.js model. Necklace and earring pages include an on-device MediaPipe try-on. Necklaces use Face Landmarker for face-aligned placement; earrings combine Face Landmarker with Pose Landmarker ear points and render each earring independently, falling back to a face-based fit if ear tracking is unavailable. Both can be fine-tuned by dragging and resizing. Camera frames and selected photos are not uploaded. MediaPipe may send usage and performance metrics. The models and MediaPipe runtime load from Google and jsDelivr; if they cannot load, manual positioning remains available.

Every SKU also has an AI-generated “On model” view using the same fictional avatar across all eight sample products, plus a six-second muted MP4 showcase. Each clip moves through front, left-turn and right-turn AI pose frames with soft crossfades and a subtle camera push-in, so the avatar visibly changes pose while presenting the jewellery. The pose changes are generated still frames joined into a short animation, not continuous video-model footage. These are illustrative styling assets; the product photography and six-angle views remain the product references.

Product prices and the gold-rate callout are illustrative demo values. No payments or live gold-rate feed are connected.

## Run locally

```powershell
cd gold-marketplace
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
flask --app app run --debug
```

Open <http://127.0.0.1:5000>. For a deployed app, set a private `SECRET_KEY` environment variable.
