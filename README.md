# Planhouse

Upload pictures of floor plans and walk through the house in 3D: **https://egaber.github.io/planhouse/**

Planhouse finds the walls, windows, doors, stairs, rooms and fixtures in a drawing, puts the floors on top of each other and builds a furnished house of them. After that everything can be changed: plan, furniture, windows, styles, stone, kitchen, stairs, heights, roof, garden, pool, parking, pergola, sun and light. A cost estimate in Hebrew is measured from the same model.

Everything runs in the browser. Drawings are read there too, and are not sent to anybody.

## Using it

1. Create an account, or look at the sample house first.
2. Choose **New plan** and add your drawings: one picture or PDF for each floor, or one sheet with several plans. Without a drawing at hand, choose **Try it with example drawings**.
3. Check the floors. Each one shows what was read on top of the drawing, which floor it is and how large. If no sizes could be read, choose **Set the size**, click two points and enter the distance between them.
4. **Build the house.** Whatever was read wrongly can be corrected in the **Plan editor**, with the drawing underneath.

What helps the reader: straight, sharp pictures without shadows, plans with written dimensions, and titles such as *Ground floor*. Room names are understood in English, Hebrew, German, French, Spanish and Italian.

### What to expect of the reading

It is good, not perfect. On 80 invented test drawings that the networks had not seen, it found about 96 % of the walls and doors, 90 % of the windows, and 89 % of the rooms with their right outline. On one drawing it found nothing. Real drawings vary more than these, so compare every floor with yours.

The scale was right within 3 % on all 33 drawings where it came from written sizes. Without sizes or areas it is a guess from the shapes, right on 12 of 32. The page then says that it is only an estimate and asks for one length.

A floor plan does not tell heights, sills, roofs or materials. Those are proposals, and so is the furniture that the drawing does not show. The result is a design visualisation, not a survey or a construction drawing.

## Accounts and privacy

- An account lives **in the browser it was made in**. Plans, drawings and saved versions are encrypted with a key that only the password opens (PBKDF2 and AES-GCM), so another person on the same computer does not see them.
- There is no server, so nobody can reset a password. The **recovery code** shown when an account is created is the only other way in.
- Clearing the data of the site deletes the plans. **Export** a plan to keep a copy or to open it on another device.
- All pages under the same `github.io` address share one browser storage. Plans stay encrypted there, but whoever chooses *Keep me signed in* leaves a key that other pages of the same owner could use. An own domain avoids that.

To sign in from every device, connect a Firebase project of your own: [cloud/README.md](./cloud/README.md). No code has to be changed.

## Development

Node.js 24 or later. Older versions lack the Web Locks that the account tests need.

```
npm ci
npm run dev            # http://127.0.0.1:5191
npm run check          # types
npm test               # unit tests
npm run build          # dist/
npm run test:browser   # the whole way in a real browser, with the build in dist/
npm run test:motion    # frame rate and draw calls, with the development server running
```

`npm run test:browser` creates two accounts, reads drawings, builds the house, changes it, reloads, exports and imports it, looks into the browser storage for anything readable, and repeats the main steps at the size of a phone. `node tests/browser.mjs https://egaber.github.io/planhouse/` does the same with the published site. `DRAWINGS="a.jpg;b.pdf"` uses other drawings and `SHOTS=folder` keeps a picture of every step. It needs Chromium for [Playwright](https://playwright.dev/docs/browsers): `npx playwright-core install chromium`.

Every push to `main` runs the unit tests, builds the site and publishes it with GitHub Pages ([pages.yml](./.github/workflows/pages.yml)).

### Where things are

| Folder | What it does |
| --- | --- |
| [src/reader](./src/reader) | From a picture to floors: networks, writing, scale, walls, openings, stairs, rooms, fixtures |
| [src/house](./src/house) | The document of a house and everything derived from it: rooms, shells, stairs, roofs, ceilings, furnishing |
| [src/kit](./src/kit) | The building kit in three.js: furniture, materials, plants, light, picture engine |
| [src/tour](./src/tour) | The 3D house and the visitor in it |
| [src/garden](./src/garden) | Garden, street, parking and pergola for any plot |
| [src/plan](./src/plan) | Drawing and editing of floor plans |
| [src/costs](./src/costs) | Quantities, prices, work plan and Gantt chart |
| [src/studio](./src/studio) | The page around the picture, with all tools |
| [src/accounts](./src/accounts) | Accounts in the browser or in Firebase |
| [src/app](./src/app) | Sign-in, list of plans, import |
| [tools/reader](./tools/reader) | Training and testing the networks |

### The networks

Two small networks ship with the site in [public/reader](./public/reader): one marks walls, openings, stairs and things (3.1 MB), the other reads writing (2.4 MB). Both were trained only on drawings that [tools/reader](./tools/reader) invents; no plan of a real person is in them or in this repository. ONNX Runtime runs them on the processor, in a worker.

```
pip install torch numpy opencv-python pillow onnx onnxruntime
cd tools/reader
python train.py plan <work folder> 10000           # needs an NVIDIA graphics card and Windows fonts
python export.py <work folder>/reader.pt ../../public/reader/plan.onnx
python exam.py <exam folder> 40 && cd ../.. && npx tsx tools/reader/exam.ts <exam folder> 0 40
```

`python tools/reader/raw.py plan.jpg plan.raw` and `npx tsx tools/reader/try.ts <folder> plan.raw` read a drawing without a browser.

## Credits

The furniture is designed for this app. The 3D parts come from an earlier walkthrough by the same author and were changed to fit any plan.

- **Surfaces, sky and plants**: public-domain (CC0) works from [Poly Haven](https://polyhaven.com/license), resized and recoloured: Kloppenheim 06, Wood Floor, Wood Table 001, Marble 01, Marble Rock 01, Rough Linen, Aerial Grass Rock, Wool Boucle, Stone Wall, Wood Textured Concrete, Island Tree 01 and 02, Tree Small 02, Gazania, Periwinkle, Fern 02, Anthurium, Bark Willow 02, Rock 08, Rock 2 and Teak Veneer.
- **Noam**, the person in third-person view, is adapted from the [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox), Copyright (c) 2020 Microsoft, [MIT License](./public/licenses/microsoft-rocketbox.txt).
- **Stone** samples are drawn for this app. Photographs and catalogues belong to the suppliers named there and are only linked.
- **Libraries**: three.js, three-gpu-pathtracer, three-mesh-bvh, React, Lucide, ONNX Runtime, PDF.js and Firebase, under their own licences.
