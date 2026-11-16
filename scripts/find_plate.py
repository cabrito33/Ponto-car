import os
from PIL import Image, ImageFilter

img_path = r"C:\Users\Utilizador\Desktop\PontoCar\public\covers\stock-cover.webp"
img = Image.open(img_path)
w, h = img.size
print(f"Dimensions: {w}x{h}")

# In the screenshot final_step_227.png:
# Look at where the plate is: between the text "carro" and the car rear:
# On the original 2400x1600 image, the car bumper is around:
# x: from ~500 to ~800, y: from ~600 to ~900
# Let's crop a few patches and save them to inspect where the text/plate is.
os.makedirs("scripts/plate_patches", exist_ok=True)

# Let's check patches around x: 400..1000, y: 550..950
for i, (x1, y1, x2, y2) in enumerate([
    (500, 600, 850, 850),
    (550, 680, 780, 820),
    (600, 700, 750, 790),
    (500, 700, 700, 850)
]):
    patch = img.crop((x1, y1, x2, y2))
    patch.save(f"scripts/plate_patches/patch_{i}.jpg", quality=90)
    print(f"Saved patch_{i}: {x1},{y1} to {x2},{y2}")
