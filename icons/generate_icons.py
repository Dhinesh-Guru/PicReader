from PIL import Image, ImageDraw

def create_icon(size):
    # Create an image with transparent background
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    
    # Calculate dimensions based on size
    padding = max(1, int(size * 0.08))
    rect_size = size - 2 * padding
    
    # Outer dark background box (rounded-like)
    bg_color = (15, 23, 42, 255) # Slate 900
    draw.rounded_rectangle(
        [padding, padding, size - padding, size - padding],
        radius=max(2, int(size * 0.15)),
        fill=bg_color
    )
    
    # Scan frame corners (glowing cyan)
    cyan = (6, 182, 212, 255) # Cyan 500
    frame_padding = padding + max(1, int(size * 0.12))
    w = max(1, int(size * 0.08)) # line width
    length = max(2, int(size * 0.2)) # line length
    
    # Top-Left corner
    draw.line([frame_padding, frame_padding, frame_padding + length, frame_padding], fill=cyan, width=w)
    draw.line([frame_padding, frame_padding, frame_padding, frame_padding + length], fill=cyan, width=w)
    
    # Top-Right corner
    draw.line([size - frame_padding, frame_padding, size - frame_padding - length, frame_padding], fill=cyan, width=w)
    draw.line([size - frame_padding, frame_padding, size - frame_padding, frame_padding + length], fill=cyan, width=w)
    
    # Bottom-Left corner
    draw.line([frame_padding, size - frame_padding, frame_padding + length, size - frame_padding], fill=cyan, width=w)
    draw.line([frame_padding, size - frame_padding, frame_padding, size - frame_padding - length], fill=cyan, width=w)
    
    # Bottom-Right corner
    draw.line([size - frame_padding, size - frame_padding, size - frame_padding - length, size - frame_padding], fill=cyan, width=w)
    draw.line([size - frame_padding, size - frame_padding, size - frame_padding, size - frame_padding - length], fill=cyan, width=w)
    
    # Horizontal glowing red scan line in the middle
    red = (239, 68, 68, 220) # Red 500 with opacity
    line_y = size // 2
    draw.line([frame_padding, line_y, size - frame_padding, line_y], fill=red, width=max(1, int(size * 0.05)))
    
    return img

# Save the icons in various sizes
create_icon(16).save('icons/icon16.png')
create_icon(48).save('icons/icon48.png')
create_icon(128).save('icons/icon128.png')
print("Icons created successfully!")
