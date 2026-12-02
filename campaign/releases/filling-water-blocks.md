# Filling Water Blocks

Water occupies a column on each tile. Ten tenths fill one block. A full block on open ground can send a tenth in all eight directions in one step. Lower surfaces get first claim, but water still spreads across level ground when there is a difference in fill. A dry bank or wall cannot be bypassed diagonally. A pool that reaches its outlet still spills into the downhill reach. The finite ocean budget and existing save quantities are unchanged.

Water keeps its connected diamond mesh. A shallow first block stays light blue, with opacity equal to fill: 0.1 is 10% opaque and 1.0 is fully opaque. Beyond one full block, the color darkens with the total water depth, including partial blocks above the first. Foam and wave movement remain, and do not create water or change a tile's stored fill.

Save, restart the host and refresh the browser (or reopen the offline HTML). Pour water on a patch of nearly level ground with a slight depression nearby. Check that several neighboring tiles wet at once, the low pocket takes more water, and the ground remains clearly visible through the thinnest film. Existing saves keep their water amounts.
