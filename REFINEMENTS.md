# Depo – Refinements

Things to fix or polish later. Add new items as we go.

- [x] Photo cropper still blank with real photos (no crop frame, Use photo disabled), fix in Phase 11.
  Fixed: photos are decoded, rotated, shrunk to max 2048 px and converted to JPEG before the cropper; unreadable formats (e.g. HEIC on Windows) show a clear message. Tested in Edge with a 12 MP photo.
