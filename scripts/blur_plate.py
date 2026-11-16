from PIL import Image, ImageFilter

img_path = r"C:\Users\Utilizador\Desktop\PontoCar\public\covers\stock-cover.webp"
img = Image.open(img_path)

# Let's inspect patch 1
# On the Porsche 911 rear, the plate has "C-911" or similar faint white numbers.
# Let's check brightness in region x: 500..800, y: 700..850
# We can apply a Gaussian blur and slight darkening (blend with surrounding dark bumper color)
# to that exact rectangle: (540, 700, 780, 830)
box = (520, 690, 800, 840)
cropped = img.crop(box)
# Blur the plate area strongly
blurred = cropped.filter(ImageFilter.GaussianBlur(radius=15))
# Darken it slightly to match the black rear bumper
darkened = blurred.point(lambda p: int(p * 0.7))
img.paste(darkened, box)

# Save back to stock-cover.webp with <= 250KB
img.save(img_path, format="WEBP", quality=52)

import os
size = os.path.getsize(img_path)
print(f"Blurred plate and saved stock-cover.webp! New size: {size} bytes ({round(size/1024)} KB)")
