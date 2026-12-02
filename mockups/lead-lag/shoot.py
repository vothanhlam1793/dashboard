"""Chụp các bản thử để so sánh: python3 shoot.py <thư-mục-ảnh>
Báo lỗi JS và phần tử tràn ngang nếu có."""
import pathlib
import sys

from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
OUT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else HERE / "shots")
OUT.mkdir(parents=True, exist_ok=True)

CASES = [
    ("desktop", 1440, 900, False),
    ("desktop-light", 1440, 900, "light"),
    ("tv-1080p", 1920, 1080, True),
    ("tv-4k", 3840, 2160, True),
]
problems = 0
with sync_playwright() as p:
    browser = p.chromium.launch()
    for view in "abc":
        for name, w, h, tv in CASES:
            page = browser.new_page(viewport={"width": w, "height": h})
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            q = "&theme=light" if tv == "light" else ("&tv=1" if tv else "")
            page.goto(f"{(HERE / 'index.html').as_uri()}?view={view}{q}")
            page.wait_for_timeout(1800)  # chờ hiệu ứng mở trang chạy xong
            # Biểu đồ: số chỗ giữ = số chart ECharts, và mọi canvas đều có điểm ảnh được vẽ
            charts = page.evaluate("""() => {
              const holders = document.querySelectorAll('.ec').length;
              const blank = [...document.querySelectorAll('.ec canvas')].filter(c => {
                const x = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
                for (let i = 3; i < x.length; i += 4) if (x[i]) return false;
                return true; }).length;
              return {ok: !!window.echarts, holders, mounted: Charts.count(), blank};
            }""")
            if not charts["ok"] or charts["holders"] != charts["mounted"] or charts["blank"]:
                errors.append(f"biểu đồ: {charts}")
            overflow = page.evaluate("document.documentElement.scrollWidth > innerWidth")
            fits = page.evaluate("document.documentElement.scrollHeight <= innerHeight")
            shot = OUT / f"{view}-{name}.png"
            page.screenshot(path=str(shot), full_page=True)
            status = "OK" if not errors and not overflow else "LỖI"
            problems += status != "OK"
            print(f"{status} {shot.name:22} tràn-ngang={overflow} vừa-1-màn={fits} lỗi-js={errors}")
            page.close()
    browser.close()
sys.exit(1 if problems else 0)
