from pathlib import Path

PRODUCTS = {
    "magsafe-deflector-holder": "holder",
    "eva-3d-car-mats": "mat",
    "quartz-polish-silane-500": "chemistry",
    "fabric-fitness-bands-set": "fitness",
    "rubber-yoga-mat-6mm": "yoga",
    "gravity-wireless-holder-15w": "holder",
    "matte-interior-cleaner-750": "chemistry",
    "latex-mini-bands-5": "fitness",
}
BASE = Path(__file__).resolve().parents[1] / "static" / "products"

def svg(kind: str) -> str:
    shapes = {
        "holder": '<rect x="310" y="230" width="180" height="300" rx="38" fill="none" stroke="#141517" stroke-width="18"/><circle cx="400" cy="380" r="58" fill="none" stroke="#FF5A1F" stroke-width="18"/><path d="M400 170v45M400 545v70" stroke="#141517" stroke-width="18" stroke-linecap="round"/>',
        "mat": '<rect x="185" y="230" width="430" height="340" rx="38" fill="none" stroke="#141517" stroke-width="20"/><path d="M210 300h380M210 380h380M210 460h380" stroke="#FF5A1F" stroke-width="16" stroke-linecap="round"/>',
        "chemistry": '<rect x="300" y="190" width="200" height="390" rx="35" fill="none" stroke="#141517" stroke-width="20"/><path d="M345 190v-48h110v48M325 365h150" fill="none" stroke="#FF5A1F" stroke-width="18"/><circle cx="400" cy="450" r="55" fill="#FF5A1F"/>',
        "fitness": '<path d="M230 280c-90 200 30 310 170 240s230 20 170-180-250-190-340-60Z" fill="none" stroke="#141517" stroke-width="22"/><path d="M285 315c-60 130 20 220 115 165s160 20 115-125" fill="none" stroke="#FF5A1F" stroke-width="22"/>',
        "yoga": '<rect x="235" y="170" width="330" height="470" rx="80" fill="none" stroke="#141517" stroke-width="22"/><path d="M300 260h200M300 340h200M300 420h200" stroke="#FF5A1F" stroke-width="18" stroke-linecap="round"/>',
    }
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800"><rect width="800" height="800" fill="#F2F3F5"/><circle cx="400" cy="400" r="285" fill="#FAFAFA"/>{shapes[kind]}</svg>'

def main() -> None:
    BASE.mkdir(parents=True, exist_ok=True)
    for slug, kind in PRODUCTS.items():
        (BASE / f"{slug}.svg").write_text(svg(kind), encoding="utf-8")

if __name__ == "__main__":
    main()
