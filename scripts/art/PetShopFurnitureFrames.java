import java.awt.geom.AffineTransform;
import java.awt.geom.Rectangle2D;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Set;
import javax.imageio.ImageIO;

import com.jpexs.decompiler.flash.SWF;
import com.jpexs.decompiler.flash.exporters.commonshape.Matrix;
import com.jpexs.decompiler.flash.tags.DefineSpriteTag;
import com.jpexs.decompiler.flash.timeline.DepthState;
import com.jpexs.decompiler.flash.timeline.Timeline;
import com.jpexs.decompiler.flash.types.RECT;

/** Export the source display list selected by PlayShopPet, without running the client. */
public final class PetShopFurnitureFrames {
    public static void main(String[] args) throws Exception {
        boolean slide = "slide".equals(args[0]);
        if (!slide && !"wheel".equals(args[0])) throw new IllegalArgumentException(args[0]);
        Path out = Path.of(args[3]);
        Files.createDirectories(out);
        double zoom = Double.parseDouble(args[4]);
        double rotation = Double.parseDouble(args[5]);
        int frames = slide ? 216 : 188;
        // Stage coordinates in twips. Leave the back plate and interaction handles out.
        RECT sourceCamera = slide ? new RECT(-80, 3840, 2190, 7570) : new RECT(800, 2440, 6600, 9020);
        Matrix alignment = new Matrix(AffineTransform.getRotateInstance(Math.toRadians(rotation),
            (sourceCamera.Xmin + sourceCamera.Xmax) / 2.0, (sourceCamera.Ymin + sourceCamera.Ymax) / 2.0));
        var bounds = alignment.transform(new Rectangle2D.Double(sourceCamera.Xmin, sourceCamera.Ymin,
            sourceCamera.Xmax - sourceCamera.Xmin, sourceCamera.Ymax - sourceCamera.Ymin));
        RECT camera = new RECT((int) Math.floor(bounds.getMinX()) - 20, (int) Math.ceil(bounds.getMaxX()) + 20,
            (int) Math.floor(bounds.getMinY()) - 20, (int) Math.ceil(bounds.getMaxY()) + 20);
        try (var originalInput = Files.newInputStream(Path.of(args[1]));
             var probeInput = Files.newInputStream(Path.of(args[2]))) {
            Selection original = select(new SWF(originalInput, false), slide);
            Selection probe = select(new SWF(probeInput, false), slide);
            align(original.timeline(), alignment);
            align(probe.timeline(), alignment);
            original.actor().isVisible = false;
            render(original.timeline(), camera, 0, zoom, out.resolve("idle.png"));
            original.actor().isVisible = true;
            for (int i = 0; i < frames; i++) {
                render(original.timeline(), camera, i, zoom, out.resolve(i + "-n.png"));
                render(probe.timeline(), camera, i, zoom, out.resolve(i + "-p.png"));
            }
        }
        System.exit(0);
    }

    // Apply the same world rotation to the whole fixture and every child of
    // its original scene. Idle art, animation and the tint probe stay aligned.
    private static void align(Timeline timeline, Matrix alignment) {
        for (DepthState layer : timeline.getFrame(0).layers.values()) {
            layer.setMATRIX(alignment.concatenate(new Matrix(layer.matrix)).toMATRIX());
        }
    }

    private static Selection select(SWF source, boolean slide) {
        Timeline root = source.getTimeline();
        keepDepths(root, slide ? Set.of(3, 132) : Set.of(132));
        Timeline controls = sprite(source, 846);
        keepDepths(controls, slide ? Set.of(39) : Set.of(52));
        if (slide) keepDepths(sprite(source, 332), Set.of(125, 127));
        Timeline fixture = slide ? controls : sprite(source, 620);
        Timeline pet = sprite(source, slide ? 489 : 618);
        // The client invokes gotoAndPlay(2) for the body and hat. The two
        // wheel layers start at frame 1 and follow their own six-frame cycle.
        for (DepthState layer : pet.getFrame(0).layers.values()) {
            if ("petBody".equals(layer.instanceName) || "hat".equals(layer.instanceName)) layer.time = 1;
        }
        DepthState actor = fixture.getFrame(0).layers.get(slide ? 39 : 11);
        actor.isVisible = true;
        return new Selection(root, actor);
    }

    private static Timeline sprite(SWF source, int id) {
        return ((DefineSpriteTag) source.getCharacter(id)).getTimeline();
    }

    private static void keepDepths(Timeline timeline, Set<Integer> depths) {
        timeline.getFrame(0).layers.keySet().retainAll(depths);
    }

    private static void render(Timeline timeline, RECT camera, int time, double zoom, Path file) throws Exception {
        var image = SWF.frameToImageGet(timeline, 0, time, null, 0, camera, new Matrix(), null, null, zoom, true, 1);
        ImageIO.write(image.getBufferedImage(), "png", file.toFile());
    }

    private record Selection(Timeline timeline, DepthState actor) {}
}
