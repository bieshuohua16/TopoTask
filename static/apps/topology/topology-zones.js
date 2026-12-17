/* A zone owns its frame; shapes refer to it without becoming a selection group. */
const TOPOLOGY_ZONE_RADIUS = 8;

function topologyZoneMembers(drawing, id) {
  return drawing.order.map(key => drawing.shapes[key]).filter(s => s?.type === 'shape' && s.zoneId === id);
}

function topologyZoneBounds(items) {
  const x = Math.min(...items.map(s => s.x));
  const y = Math.min(...items.map(s => s.y));
  return { x, y, w:Math.max(...items.map(s => s.x+s.w))-x, h:Math.max(...items.map(s => s.y+s.h))-y };
}

function loadTopologyZones(drawing, stored) {
  const zones = drawing.zones = Object.assign(Object.create(null), stored);
  const legacy = new Map();
  for (const id of drawing.order) {
    const s = drawing.shapes[id], old = s?.topologyZone;
    if (s?.type !== 'shape' || !old?.box || !Array.isArray(old.member) || typeof old.id !== 'string') continue;
    if (!legacy.has(old.id)) legacy.set(old.id, { old, members:[] });
    legacy.get(old.id).members.push({ s, base:old.member });
    s.zoneId = old.id;
    delete s.topologyZone;
  }
  for (const [id, { old, members }] of legacy) {
    if (zones[id]) continue;
    // Preserve the old frame, including any changes made to its devices before migration.
    const left = Math.min(...members.map(({s,base}) => s.x-base[0]));
    const top = Math.min(...members.map(({s,base}) => s.y-base[1]));
    const right = Math.max(...members.map(({s,base}) => s.x+s.w-base[0]-base[2]));
    const bottom = Math.max(...members.map(({s,base}) => s.y+s.h-base[1]-base[3]));
    const b = old.box;
    zones[id] = makeTopologyZone(id, old.text, old.color,
      { x:b.x+left, y:b.y+top, w:b.w+right-left, h:b.h+bottom-top },
      members.map(({s}) => s), old.titleOffset);
  }
}

function makeTopologyZone(id, text, color, box, members, titleOffset) {
  const b = members.length ? topologyZoneBounds(members) : null;
  const padding = b ? [b.x-box.x, b.y-box.y, box.x+box.w-b.x-b.w, box.y+box.h-b.y-b.h] : [20,40,20,20];
  return { id, text, color, box, padding, titleOffset };
}

function topologyZoneBox(drawing, zone) {
  const members = zone.fixed ? [] : topologyZoneMembers(drawing, zone.id);
  if (!members.length) return zone.box;
  const b = topologyZoneBounds(members);
  const [l,t,r,bt] = zone.padding;
  return { x:b.x-l, y:b.y-t, w:b.w+l+r, h:b.h+t+bt };
}

function* topologyZones(drawing) {
  for (const zone of Object.values(drawing.zones || {})) {
    yield { ...zone, box:topologyZoneBox(drawing,zone) };
  }
}

function hitTopologyZone({x,y}) {
  if (state.tool !== 'select') return null;
  let zone = null;
  for (const { id, box } of topologyZones(model)) {
    if (rectContains(box,x,y)) zone=model.zones[id];
  }
  return zone;
}

function newTopologyZoneId() {
  let id;
  do { id='zone:'+newId(); } while (Object.hasOwn(model.zones,id));
  return id;
}

function moveTopologyItems(drawing, zones, shapes, dx, dy) {
  const ids = new Set([...shapes, ...zones.flatMap(z => topologyZoneMembers(drawing,z.id))].map(s => s.id));
  for (const c of Object.values(drawing.shapes)) {
    if (c?.type !== 'connector' || !ids.has(c.start?.shapeId) || !ids.has(c.end?.shapeId)) continue;
    if (topologyRoute(c,drawing.shapes)) translateTopologyRoute(c.topologyRoute,dx,dy);
    if (c.custom) for (const p of c.points || []) { p.x+=dx; p.y+=dy; }
  }
  for (const id of ids) { const s=drawing.shapes[id]; s.x+=dx; s.y+=dy; }
  for (const zone of zones) zone.box = { ...zone.box, x:zone.box.x+dx, y:zone.box.y+dy };
}

function translateTopologyRoute(route, dx, dy) {
  route.start[0]+=dx; route.start[1]+=dy; route.end[0]+=dx; route.end[1]+=dy;
  for (const p of route.points) { p.x+=dx; p.y+=dy; }
  if (route.label) { route.label.x+=dx; route.label.y+=dy; }
}

function renderTopologyZones(drawing, layer) {
  for (const { box, color, text, titleOffset, fillOpacity = .055, dashed } of topologyZones(drawing)) {
    const { dx = 0, dy = 0 } = titleOffset || {};
    const g = svgEl('g', { class:'topology-zone', 'pointer-events':'none' });
    const rect = { x:box.x, y:box.y, width:box.w, height:box.h, rx:TOPOLOGY_ZONE_RADIUS };
    g.appendChild(svgEl('rect', {
      ...rect, fill:color, 'fill-opacity':fillOpacity, stroke:color, 'stroke-opacity':'.32',
      'stroke-width':1.2, ...(dashed && { 'stroke-dasharray':'6 4' }),
    }));
    const titleWidth = cardTextWidth(text,14)+18;
    const tx = box.x+Math.max(6,Math.min(14+dx,box.w-titleWidth-6)), ty = box.y+dy;
    g.appendChild(svgEl('rect', { x:tx, y:ty+14, width:3, height:15, rx:1, fill:color }));
    const title = svgEl('text', { x:tx+10, y:ty+26, fill:color, 'font-size':14, 'font-weight':700,
      'font-family':'Microsoft YaHei, sans-serif' });
    title.textContent = text;
    g.appendChild(title);
    layer.appendChild(g);
  }
}

function selectedTopologyZones() {
  return [...state.zoneSel].map(id=>model.zones[id]).filter(Boolean);
}

function selectedTopologyZone() {
  if (state.zoneSel.size===1 && !state.sel.size) return model.zones[state.zoneSel.values().next().value];
}

function selectTopologyZone(id, additive = false) {
  if (!additive) selectOnly(null);
  if (additive && state.zoneSel.has(id)) state.zoneSel.delete(id);
  else state.zoneSel.add(id);
  aiSwitchTab(false);
  render();
}

function removeTopologyZones(zones) {
  for (const zone of zones) {
    for (const s of topologyZoneMembers(model,zone.id)) delete s.zoneId;
    delete model.zones[zone.id];
    state.zoneSel.delete(zone.id);
  }
}

function deleteTopologyZone() {
  const zone = selectedTopologyZone();
  if (!zone) return;
  deleteSelection();
}

function setTopologyZoneMembership(shapes, id) {
  for (const oldId of new Set(shapes.map(s => s.zoneId))) {
    const old = model.zones[oldId];
    if (old && !old.fixed) old.box = topologyZoneBox(model,old);
  }
  for (const s of shapes) {
    if (Object.hasOwn(model.zones,id)) s.zoneId=id;
    else delete s.zoneId;
  }
}

function newTopologyZone(at) {
  if (state.demo) return;
  setTool('select');
  const members = at ? [] : selShapes(), c = at || clientToModel(
    svg.getBoundingClientRect().left+canvasHost.clientWidth/2,
    svg.getBoundingClientRect().top+canvasHost.clientHeight/2);
  const b = members.length ? topologyZoneBounds(members) : null;
  const box = b ? { x:b.x-20, y:b.y-40, w:b.w+40, h:b.h+60 }
    : { x:Math.round(c.x)-130, y:Math.round(c.y)-75, w:260, h:150 };
  const id = newTopologyZoneId();
  model.zones[id] = makeTopologyZone(id,'新分区','#2456a6',box,members);
  setTopologyZoneMembership(members,id);
  selectTopologyZone(id);
  commit();
  beginTopologyZoneRename();
}

function beginTopologyZoneRename() {
  setRightCollapsed(false);
  const input = $('#zoneTitle');
  if (input) { input.focus(); input.select(); }
}

function renderTopologyZoneHandles(zone, handles) {
  const b = topologyZoneBox(model,zone);
  overlay.appendChild(svgEl('rect', { 'data-zone-selection':zone.id, x:b.x, y:b.y, width:b.w, height:b.h, rx:TOPOLOGY_ZONE_RADIUS, fill:'none',
    stroke:'#5b6cf0', 'stroke-width':1.5, 'stroke-dasharray':'5 3', 'pointer-events':'none',
    'vector-effect':'non-scaling-stroke' }));
  if (!handles) return;
  for (const dir of ['nw','n','ne','e','se','s','sw','w']) {
    const x = b.x + (dir.includes('w') ? 0 : dir.includes('e') ? b.w : b.w/2);
    const y = b.y + (dir.includes('n') ? 0 : dir.includes('s') ? b.h : b.h/2);
    const size = 8/state.zoom;
    HANDLES.push({ kind:'resizeZone', id:zone.id, dir, x, y, hitSize:7/state.zoom });
    overlay.appendChild(svgEl('rect', { x:x-size/2, y:y-size/2, width:size, height:size, rx:1,
      fill:'#fff', stroke:'#5b6cf0', 'stroke-width':1.5, 'vector-effect':'non-scaling-stroke',
      cursor:`${dir}-resize`, 'pointer-events':'all', 'data-zone-handle':dir }));
  }
}

function resizeTopologyZone(zone, b, dir, dx, dy) {
  const minW = Math.ceil(cardTextWidth(zone.text,14))+36, minH = 48;
  const x = dir.includes('w') ? Math.min(b.x+dx,b.x+b.w-minW) : b.x;
  const y = dir.includes('n') ? Math.min(b.y+dy,b.y+b.h-minH) : b.y;
  const w = dir.includes('e') ? Math.max(minW,b.w+dx) : b.x+b.w-x;
  const h = dir.includes('s') ? Math.max(minH,b.h+dy) : b.y+b.h-y;
  zone.box = { x,y,w,h };
  zone.fixed = true;
}

function topologyZonePropertyPanel(zone) {
  const box = $('#propContent'), b = topologyZoneBox(model,zone);
  const n = topologyZoneMembers(model,zone.id).length;
  box.innerHTML = `<div class="prop-sec"><h4>分区 · ${n} 个成员</h4><div class="prop-grid">
    <div class="pfield full"><label for="zoneTitle">名称</label><input id="zoneTitle" type="text" maxlength="100" value="${escHtml(zone.text)}"></div>
    ${pInput('宽度','zoneWidth',Math.round(b.w),'number',36)}${pInput('高度','zoneHeight',Math.round(b.h),'number',48)}
    <div class="pfield full"><label class="ck"><input id="zoneAuto" type="checkbox" ${zone.fixed?'':'checked'}> 自动包裹成员</label></div>
  </div></div><div class="prop-sec"><h4>外观</h4><div class="prop-grid">
    <div class="pfield"><label for="zoneColor">分区颜色</label><input id="zoneColor" type="color" value="${/^#[0-9a-f]{6}$/i.test(zone.color)?zone.color:'#2456a6'}"></div>
    <div class="pfield"><label for="zoneBorder">边框线型</label><select id="zoneBorder"><option value="solid">实线</option><option value="dash"${zone.dashed?' selected':''}>虚线</option></select></div>
    <div class="pfield full"><label for="zoneFill">填充不透明度</label><input id="zoneFill" type="range" min="0" max="0.5" step="0.005" value="${zone.fillOpacity ?? .055}"></div>
  </div></div><div class="prop-sec"><button type="button" class="btn zone-remove" id="zoneRemove">删除分区框</button></div>`;
  const save = () => { commit(); render(); };
  const title = $('#zoneTitle');
  title.onchange = () => {
    const text = title.value.trim();
    if (text && text !== zone.text) {
      zone.text = text;
      delete zone.titleOffset;
      const minW = Math.ceil(cardTextWidth(text,14))+36;
      const b = topologyZoneBox(model,zone);
      if (b.w < minW) {
        if (zone.fixed || !n) zone.box.w = minW;
        else zone.padding[2] += minW-b.w;
        box.querySelector('[data-prop="zoneWidth"]').value = minW;
      }
      save();
    }
    title.value = zone.text;
  };
  for (const input of box.querySelectorAll('input')) input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); input.blur(); }
    if (e.key === 'Escape' && input === title) title.value = zone.text;
  });
  $('#zoneAuto').onchange = e => {
    zone.box = topologyZoneBox(model,zone);
    zone.fixed = !e.target.checked;
    save(); syncProps();
  };
  for (const [prop, dir] of [['zoneWidth','e'],['zoneHeight','s']]) {
    const input = box.querySelector(`[data-prop="${prop}"]`);
    input.setAttribute('aria-label',dir === 'e' ? '宽度' : '高度');
    input.onchange = () => {
      const b = topologyZoneBox(model,zone), value = input.valueAsNumber;
      if (Number.isFinite(value)) {
        resizeTopologyZone(zone,b,dir,dir === 'e' ? value-b.w : 0,dir === 's' ? value-b.h : 0);
        $('#zoneAuto').checked = false;
        save();
      }
      const result = topologyZoneBox(model,zone);
      input.value = Math.round(dir === 'e' ? result.w : result.h);
    };
  }
  $('#zoneColor').onchange = e => { zone.color=e.target.value; save(); };
  $('#zoneBorder').onchange = e => { zone.dashed=e.target.value==='dash'; save(); };
  $('#zoneFill').oninput = e => { zone.fillOpacity=Number(e.target.value); render(); };
  $('#zoneFill').onchange = save;
  $('#zoneRemove').onclick = deleteTopologyZone;
}

function topologyZoneMembershipField(shapes) {
  const zones = Object.values(model.zones);
  if (!zones.length || !shapes.length) return '';
  const current = shapes[0].zoneId || '';
  const mixed = shapes.some(s => (s.zoneId || '') !== current);
  return `<div class="prop-sec"><div class="pfield"><label for="zoneMembership">移到分区</label>
    <select id="zoneMembership">${mixed?'<option disabled selected>多个分区</option>':''}<option value="">不属于分区</option>
    ${zones.map(z=>`<option value="${escHtml(z.id)}"${!mixed && z.id===current?' selected':''}>${escHtml(z.text)}</option>`).join('')}
    </select></div></div>`;
}

function bindTopologyZoneMembership() {
  const field = $('#zoneMembership');
  if (!field) return;
  field.onchange = () => {
    setTopologyZoneMembership(selShapes(),field.value);
    commit(); render(); syncProps();
  };
}
