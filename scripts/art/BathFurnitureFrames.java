import java.nio.file.Files;
import java.nio.file.Path;
import javax.imageio.ImageIO;

import com.jpexs.decompiler.flash.SWF;
import com.jpexs.decompiler.flash.exporters.commonshape.Matrix;
import com.jpexs.decompiler.flash.tags.DefineSpriteTag;
import com.jpexs.decompiler.flash.timeline.Timeline;
import com.jpexs.decompiler.flash.types.RECT;

/** Sample the original wash layers on their shared clock. */
public final class BathFurnitureFrames {
    public static void main(String[] args) throws Exception {
        Path out = Path.of(args[2]);
        Files.createDirectories(out);
        int clip = Integer.parseInt(args[3]);
        int emptyTubLayer = Integer.parseInt(args[4]);
        int last = Integer.parseInt(args[5]);
        int propFrame = Integer.parseInt(args[6]);
        double zoom = Double.parseDouble(args[7]);
        try (var normalInput = Files.newInputStream(Path.of(args[0]));
             var probeInput = Files.newInputStream(Path.of(args[1]))) {
            var normal = new SWF(normalInput, false);
            var probe = new SWF(probeInput, false);
            var wash = sprite(normal, clip);
            var bounds = wash.getRect();
            RECT camera = new RECT(bounds.Xmin - 20, bounds.Xmax + 20, bounds.Ymin - 20, bounds.Ymax + 20);
            Timeline original = wash.getTimeline(), tinted = sprite(probe, clip).getTimeline();
            for (int frame = 0; frame <= last; frame++) {
                render(original, camera, frame, zoom, out.resolve(frame + "-n.png"));
                render(tinted, camera, frame, zoom, out.resolve(frame + "-p.png"));
            }
            // The last settled scene contains the empty tub and its highlight
            // in a separate layer from the Ram. Keep their exact room anchor.
            var tub = sprite(normal, emptyTubLayer).getTimeline();
            tub.getFrame(propFrame).layers.values().removeIf(layer ->
                layer.characterId != 205 && layer.characterId != 206 && layer.characterId != 222);
            original.getFrame(0).layers.values().removeIf(layer -> layer.characterId != emptyTubLayer);
            render(original, camera, propFrame, zoom, out.resolve("prop.png"));
        }
        System.exit(0);
    }

    private static DefineSpriteTag sprite(SWF source, int id) {
        return (DefineSpriteTag) source.getCharacter(id);
    }

    private static void render(Timeline timeline, RECT camera, int time, double zoom, Path file) throws Exception {
        var image = SWF.frameToImageGet(timeline, 0, time, null, 0, camera, new Matrix(), null, null, zoom, true, 1);
        ImageIO.write(image.getBufferedImage(), "png", file.toFile());
    }
}
