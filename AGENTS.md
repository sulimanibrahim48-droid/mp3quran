# Architecture
- Keep mushaf timing helpers separate from the reader UI; match timing reads by the exact audio folder so timestamps never apply to a different recording.
- Track the audio surah independently of the displayed page; automatic page turns must not restart playback on pages containing multiple surahs.
- Persist the mushaf's last displayed page as a device reading preference separately from the manual bookmark; explicit page links take priority so linked surahs still open correctly.
- Render ayah timing polygons only over their matching API vector page using its actual viewBox; JPG page geometry differs and would highlight the wrong words.
- Composite ayah highlights in a separate SVG layer from numeral frames, blending that layer inside the isolated page so decoration cannot affect highlight rendering.