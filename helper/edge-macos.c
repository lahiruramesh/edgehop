// Edge watcher for macOS: polls the global cursor position via CoreGraphics
// and prints the same line protocol as edge-windows.py:
//   "ready both", "enter left|right", "leave left|right"
// Build: clang -O2 -framework ApplicationServices -o edge-macos edge-macos.c
#include <ApplicationServices/ApplicationServices.h>
#include <stdio.h>
#include <unistd.h>

int main(void) {
    int lastEdge = 0; /* 0 none, -1 left, 1 right */
    printf("ready both\n");
    fflush(stdout);
    for (;;) {
        CGEventRef ev = CGEventCreate(NULL);
        CGPoint p = CGEventGetLocation(ev);
        CFRelease(ev);
        CGRect b = CGDisplayBounds(CGMainDisplayID());
        int edge = 0;
        if (p.x <= b.origin.x + 0.5)
            edge = -1;
        else if (p.x >= b.origin.x + b.size.width - 1.5)
            edge = 1;
        if (edge != lastEdge) {
            if (lastEdge == -1) printf("leave left\n");
            if (lastEdge == 1) printf("leave right\n");
            if (edge == -1) printf("enter left\n");
            if (edge == 1) printf("enter right\n");
            fflush(stdout);
            lastEdge = edge;
        }
        usleep(30000);
    }
}
