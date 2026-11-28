# Contour Workshop

For testers: use Code → Download ZIP on GitHub, extract the entire folder, and open index.html in Edge or Chrome. The app runs locally without installation or a server. The demo drawing works immediately. For scan-to-vector editing, load your scan, calibrate its scale, then choose Trace scan and Preview trace.

Open index.html in Edge or Chrome. The editor runs locally. Open DXF / project accepts ASCII planar DXF and the editor's native JSON project. Select the source drawing unit at import. Geometry is stored in millimeters with a Y-up axis. The demo is an editable neutral plate.

Choose a repair tool and click an outline. For a span, choose two endpoints. The amber trace shows the original and the green contour shows the result. Switch Other closed route to replace the complementary span. Optimize curve exposes two purple tangent handles. The radius field controls fillet radius and the signed bow for Make arc. Apply commits a preview. Cancel discards it. Undo and Redo cover committed geometry and scan edits.

Load scan accepts PNG, JPEG, and uncompressed 8-bit grayscale or RGB strip-based TIFF scans in standard orientation. On Windows, run Convert-Scan.ps1 to convert the first frame of a TIFF into a full-resolution PNG. In Calibrate scan mode enter the measured distance and click its two ends. This calibrates scale assuming square pixels. The first point stays fixed. Save project retains the underlay, its scale and position, and editable curves.

Export R12 DXF writes the committed geometry using the selected unit. Set the receiving Aspire job to that same unit. The exporter retains analytic circles and polyline bulges. Cubics become chords using the tolerance in millimeters. Preview DXF chords overlays the approximation on the selected contour. The underlay is excluded.

Supported DXF input entities are LINE, ARC, CIRCLE, 2D POLYLINE and LWPOLYLINE in the XY plane. Blocks, text, splines, and native FlexiSIGN files are outside this version. Use planar data with standard extrusion and specify units manually. Inspect imports before export.

Run node verify.cjs for synthetic geometry and interchange checks.


## Cuts, point reduction, and arrays

Select a contour in Object mode, then choose a tool. The inspector can switch between the selected object and all objects. Preview the result and choose Apply for one undoable edit. Cancel discards the preview.

- Break path accepts multiple clicks on one contour, including positions inside a span. Scissors accepts a single outline click or a dragged cutting line. Both produce independent open paths and preserve circular arcs and cubic handles.
- Cleaver accepts a dragged line or two clicks. It slices open contours into open pieces and adds closing edges to closed pieces. Pink edges show what it will add. Extend the line through the full outline. Cuts across another contour along a proposed closing edge require compound-region handling and are rejected. Use simple, non-self-intersecting outlines.
- Change start point can split a closed contour at the selected point. Picking the last endpoint on an open contour reverses its traversal. Reverse direction reverses line, arc, and cubic paths.
- Reduce points simplifies straight-segment traces. Tolerance uses the current display unit. The corner threshold is a change in direction in degrees. The algorithm checks all original vertices in each merged run, requires monotone progress along the chord, and screens the affected region against neighboring geometry. Conservative screening may retain more nodes near other contours. Curves, analytic circles, endpoints, and the closed seam are preserved during whole-contour reduction. Limit to picked span protects its boundary nodes and leaves the rest of the path alone.
- Rectangular arrays take rows, columns, and independent center-to-center displacement along X and Y. Linear arrays accept a displacement vector or distance and angle. Polar arrays take a center, signed sweep, count, and optional rotation. When rotation is disabled, the center of the selection's geometric bounds follows the orbit and the group retains its orientation. Counts include the source. A full polar turn skips the duplicate at 360 degrees.
- Applying an array creates ordinary editable objects. The scan stays stationary. Use Fit drawing after Apply if copies extend beyond the current view. All new geometry passes through the existing project and R12 DXF writers.

Run node verify-advanced.cjs for additional geometry checks.

## Release versions

The page header and browser tab identify the build as Contour Workshop followed by its version. Published builds use matching annotated Git tags of the form `vMAJOR.MINOR.PATCH`. Use a minor increment for new features and a patch increment for fixes. During initial development the major version is zero. Append `-dev` to distinguish a working build from a tagged release.

To release, update the version in the heading and title in index.html, run both verification scripts, commit the tested files, and push the commit and matching annotated tag together.
