import { Info } from 'lucide-react';
import type { Quality } from '../tour/state';

/** How to get around, and what the model does and does not promise. */
export function Help({quality,busy,breeze,choose,air}:{quality:Quality;busy:boolean;breeze:boolean;choose:(q:Quality)=>void;air:(on:boolean)=>void}){
  return <>
    <div className="helpGrid">
      <div>
        <h3>Moving around</h3>
        <dl>
          <dt>Walk</dt><dd>W / A / S / D, or Up and Down. Hold Shift to move faster. Walk toward a door to open it, and take the stairs to change floors.</dd>
          <dt>Look</dt><dd>Drag the picture, or turn with Left and Right. Free look follows your mouse until Esc.</dd>
          <dt>Touch</dt><dd>Hold the movement pad and drag the picture with your other thumb. Pinch to zoom.</dd>
          <dt>Go to</dt><dd>Click the large room name to jump anywhere, use the arrows beside it to tour the floor, or pick a floor on the right.</dd>
          <dt>Zoom</dt><dd>Scroll, pinch or press − and +. Press 0 for the original framing.</dd>
          <dt>Follow</dt><dd>Press V or choose Follow to see Noam, a person of the height set in Heights, from behind. Drag to look at him from any side. Zoom moves the camera closer.</dd>
          <dt>Sit</dt><dd>Next to a sofa, chair, bar stool, bench, garden seat or bed, press E to sit down and again to stand up. On a bed or sunbed, L lies down.</dd>
          <dt>TV</dt><dd>Face a television and press T to turn it on or off.</dd>
          <dt>Doors</dt><dd>Doors open by themselves. Press E in front of one to hold it open or closed until you walk away.</dd>
        </dl>
        <h3>Three views</h3>
        <p><b>Walk</b> is the house at eye level. <b>Cutaway</b> opens the selected floor from above. <b>Exterior</b> shows the whole house on its plot. <b>Floor plan</b> has the sizes and your original drawing.</p>
        <h3>Measuring</h3>
        <p>Choose <b>Measure</b> or press <b>M</b>, then click two surfaces. The tape snaps to corners and square runs. Esc clears; Backspace removes the last tape. <b>Dimensions</b> shows the sizes of the room, its ceiling and the furniture around you.</p>
        <p>Choose <b>Cabinets</b> or press <b>C</b>, then tap a drawer or a wardrobe door. <b>Stops at</b> tells how far it opens before it hits something.</p>
        <h3>Light</h3>
        <p>Choose <b>Daylight</b>, <b>Golden hour</b> or <b>Night</b>. <b>Sun &amp; shadow</b> takes a date and slides through the day at the address of your house. Set the north of your plan there as well.</p>
               <h3>Smooth movement</h3>
               <p>While you move, the picture adapts to your graphics card. Stand still for a moment and it sharpens to full detail, then the card rests. <b>Breeze</b> beside <b>Insane Reality</b> moves the leaves, grass and water. It is off until you turn it on, and this browser remembers your choice.</p>
               <p>If walking is still not smooth, turn on <b>Fast rendering</b> below. In the graphics settings of Windows, set your browser to <b>High performance</b> to use a separate graphics card.</p>      </div>
      <div>
        <h3>Changing the house</h3>
        <p>The shelf below the picture has a tool for each part of the house: styles, stone, kitchen, living, dining, entry, parking, garden, stairs, heights, roof and pergola. <b>Finishes</b> shows the materials where you are.</p>
        <p><b>Furniture</b> moves, turns, resizes and removes pieces, in the picture or on the plan. Compare <b>Layout A</b> and <b>Layout B</b> with the original. <b>Windows</b> changes size, height and glass.</p>
        <p><b>Plan editor</b> is for everything that was read wrongly or that you want to change: walls, rooms, doors, windows, stairs, floors and furniture. The original drawing can lie under it.</p>
        <p><b>Costs</b> estimates the construction in Hebrew: quantities measured from this model, prices, a monthly work plan and a Gantt chart. The prices are market prices of December 2026, not quotes.</p>
        <p>Every change is saved by itself. Undo and redo with Ctrl+Z and Ctrl+Y. Click the name of the plan to keep <b>versions</b> or to export a backup.</p>
        <h3>What is to scale?</h3>
        <p>One unit is one metre. Walls, openings, rooms and stairs follow your drawing at the scale you confirmed when it was read. A floor plan does not tell heights, sills, roofs, finishes or furniture styles, so those are proposals you can change.</p>
        <p className="note">This is a design visualisation, not a survey or a construction drawing. Check important sizes against the original plans.</p>
      </div>
    </div>
    <div className="settings">
      <label><input type="checkbox" checked={quality==='insane'} disabled={busy} onChange={e=>choose(e.target.checked?'insane':'standard')}/> Insane Reality</label><span>More realistic daylight, soft shadows and reflections. Needs a strong graphics card, and gets sharper when you stand still.</span>
      <label><input type="checkbox" checked={quality==='fast'} disabled={busy} onChange={e=>choose(e.target.checked?'fast':'standard')}/> Fast rendering</label><span>Lower resolution, fewer leaves, and simpler light and reflections for slower graphics cards.</span>
      <label><input type="checkbox" checked={breeze} disabled={busy} onChange={e=>air(e.target.checked)}/> Breeze</label><span>Moving leaves, grass and water. Keeps the graphics card busy while the garden is in view.</span>
    </div>
    <div className="sourceLine"><Info/><span>The furniture is designed for this app. Surface photographs and the sky are public-domain works from Poly Haven. Noam is adapted from the Microsoft Rocketbox Avatar Library, Copyright (c) 2020 Microsoft, under the <a href="./licenses/microsoft-rocketbox.txt" target="_blank" rel="noreferrer">MIT License</a>. Everything runs in your browser: your plans are not sent to anybody to be drawn.</span></div>
  </>;
}
