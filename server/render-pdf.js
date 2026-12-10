// Executed by GJS (GNOME JavaScript). Pango shapes Unicode text and chooses fallback fonts.
const {Gio, Pango, PangoCairo} = imports.gi
const Cairo = imports.cairo
const input = new Gio.DataInputStream({base_stream:new Gio.UnixInputStream({fd:0})})
const [json] = input.read_line_utf8(null)
const sections = JSON.parse(json)
const surface = new Cairo.PDFSurface(ARGV[0],595,842)
const context = new Cairo.Context(surface)
let y = 42
for (const {heading,lines} of sections) {
  if (y > 740) { context.showPage(); y=42 }
  draw(heading,true)
  for (const line of lines) draw(line,false)
  y += 8
}
context.showPage()
// Older GJS releases finalize PDF surfaces when the process exits.
if (typeof surface.finish === 'function') surface.finish()

function draw(text, bold) {
  const layout = PangoCairo.create_layout(context)
  layout.set_width(508 * Pango.SCALE)
  layout.set_wrap(Pango.WrapMode.WORD_CHAR)
  const font = Pango.FontDescription.from_string(bold?'Noto Sans Bold':'Noto Sans')
  font.set_absolute_size((bold?14:11)*Pango.SCALE)
  layout.set_font_description(font)
  layout.set_text(text,-1)
  // LayoutLine introspection is broken in some GJS/Pango combinations.
  // Render the full layout through a clip for each wrapped line so it can paginate.
  const iterator = layout.get_iter()
  do {
    const [top, bottom] = iterator.get_line_yrange().map(value => value / Pango.SCALE)
    const lineHeight = bottom - top
    const height = Math.max(15, lineHeight + 3)
    if (y + height > 800) { context.showPage(); y = 42 }
    context.save()
    context.rectangle(42, y, 508, lineHeight)
    context.clip()
    context.moveTo(42, y - top)
    PangoCairo.show_layout(context, layout)
    context.restore()
    y += height
  } while (iterator.next_line())
  y+=3
}
