#!/usr/bin/env python3
"""Invisible 1px layer-shell strips on the left/right screen edges.

Prints "enter left", "leave left", "enter right", "leave right" to stdout
when the pointer touches/leaves an edge. Needs a wlr-layer-shell compositor
(labwc, sway, ...) and must be started with:
  LD_PRELOAD=/usr/lib/x86_64-linux-gnu/libgtk4-layer-shell.so.0
"""
import os
import sys

import gi
gi.require_version('Gtk', '4.0')
gi.require_version('Gtk4LayerShell', '1.0')
from gi.repository import Gio, Gtk, Gtk4LayerShell as LayerShell  # noqa: E402

DEBUG = os.environ.get('EDGE_DEBUG') == '1'
STRIP_WIDTH = 8 if DEBUG else 1


def emit(event: str, edge: str) -> None:
    print(f"{event} {edge}", flush=True)


def make_strip(app: Gtk.Application, edge_name: str, edge: LayerShell.Edge) -> None:
    win = Gtk.Window(application=app)
    LayerShell.init_for_window(win)
    LayerShell.set_namespace(win, f"edgehop-{edge_name}")
    LayerShell.set_layer(win, LayerShell.Layer.OVERLAY)
    LayerShell.set_anchor(win, edge, True)
    LayerShell.set_anchor(win, LayerShell.Edge.TOP, True)
    LayerShell.set_anchor(win, LayerShell.Edge.BOTTOM, True)
    LayerShell.set_exclusive_zone(win, -1)
    LayerShell.set_keyboard_mode(win, LayerShell.KeyboardMode.NONE)
    win.set_default_size(STRIP_WIDTH, 1)

    css = Gtk.CssProvider()
    # not fully transparent: some compositors skip input on all-alpha-0 surfaces
    color = b"rgba(255,0,0,0.8)" if DEBUG else b"rgba(0,0,0,0.01)"
    css.load_from_data(b"window { background-color: %s; }" % color)
    Gtk.StyleContext.add_provider_for_display(
        win.get_display(), css, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION)

    motion = Gtk.EventControllerMotion()
    motion.connect('enter', lambda *_: emit('enter', edge_name))
    motion.connect('leave', lambda *_: emit('leave', edge_name))
    if DEBUG:
        motion.connect('motion', lambda _c, x, y: emit(f'motion {x:.0f},{y:.0f}', edge_name))
        win.connect('map', lambda *_: emit('mapped', edge_name))
    win.add_controller(motion)
    win.present()


def on_activate(app: Gtk.Application) -> None:
    make_strip(app, 'left', LayerShell.Edge.LEFT)
    make_strip(app, 'right', LayerShell.Edge.RIGHT)
    emit('ready', 'both')


def main() -> int:
    if not LayerShell.is_supported():
        print("error layer-shell not supported by this compositor", flush=True)
        return 1
    app = Gtk.Application(application_id='dev.lahiru.edgehop.edges',
                          flags=Gio.ApplicationFlags.NON_UNIQUE)
    app.connect('activate', on_activate)
    app.hold()
    return app.run(None)


if __name__ == '__main__':
    sys.exit(main())
