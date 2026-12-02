import java.awt.geom.AffineTransform;
import java.awt.geom.Rectangle2D;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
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
    // The two copies of rim 493 have a 490 × 65 twip separation. The ring and
    // rung slopes come from the centerlines of original bitmaps 492 and 494.
    private static final double WHEEL_AXLE_SLOPE = 65.0 / 490.0;
    private static final double WHEEL_RIM_SLOPE = -0.074;
    private static final double WHEEL_RUNG_SLOPE = 0.100;

    public static void main(String[] args) throws Exception {
        boolean slide = "slide".equals(args[0]);
        if (!slide && !"wheel".equals(args[0])) throw new IllegalArgumentException(args[0]);
        Path out = Path.of(args[3]);
        Files.createDirectories(out);
        double zoom = Double.parseDouble(args[4]);
        int frames = slide ? 216 : 188;
        // Stage coordinates in twips. Leave the back plate and interaction handles out.
        RECT sourceCamera = slide ? new RECT(-80, 3840, 2190, 7570) : new RECT(800, 2440, 6600, 9020);
        double centerX = (sourceCamera.Xmin + sourceCamera.Xmax) / 2.0;
        double centerY = (sourceCamera.Ymin + sourceCamera.Ymax) / 2.0;
        AffineTransform fitting = AffineTransform.getTranslateInstance(centerX, centerY);
        if (slide) fitting.rotate(Math.toRadians(Double.parseDouble(args[5])));
        else fitting.concatenate(new AffineTransform(1, -WHEEL_AXLE_SLOPE, -WHEEL_RIM_SLOPE, 1, 0, 0));
        fitting.translate(-centerX, -centerY);
        Matrix alignment = new Matrix(fitting);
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
                turnWheel(original.wheel(), i);
                turnWheel(probe.wheel(), i);
                render(original.timeline(), camera, i, zoom, out.resolve(i + "-n.png"));
                render(probe.timeline(), camera, i, zoom, out.resolve(i + "-p.png"));
            }
        }
        System.exit(0);
    }

    // Apply the same room alignment to the whole fixture and every child of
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
        List<WheelTread> wheel = slide ? List.of() : levelWheelParts(source, fixture);
        Timeline pet = sprite(source, slide ? 489 : 618);
        // The client invokes gotoAndPlay(2) for the body and hat. The two
        // wheel layers start at frame 1 and follow their own six-frame cycle.
        for (DepthState layer : pet.getFrame(0).layers.values()) {
            if ("petBody".equals(layer.instanceName) || "hat".equals(layer.instanceName)) layer.time = 1;
        }
        DepthState actor = fixture.getFrame(0).layers.get(slide ? 39 : 11);
        actor.isVisible = true;
        return new Selection(root, actor, wheel);
    }

    private static List<WheelTread> levelWheelParts(SWF source, Timeline fixture) {
        var layers = fixture.getFrame(0).layers;
        DepthState farStand = layers.get(1), nearStand = layers.get(34);
        Matrix far = new Matrix(farStand.matrix), near = new Matrix(nearStand.matrix);
        // Both stands are the same drawing. Split the depth offset between
        // them so their feet meet the same floor line below the level axle.
        double heightDifference = near.translateY - far.translateY
            - WHEEL_AXLE_SLOPE * (near.translateX - far.translateX);
        far.translateY += heightDifference / 2;
        near.translateY -= heightDifference / 2;
        farStand.setMATRIX(far.toMATRIX());
        nearStand.setMATRIX(near.toMATRIX());

        // The source alternates two held drawings. Walk the original tread
        // positions in reverse so front treads rise and back treads descend.
        // The ring layers still straddle the untouched body and hat timeline.
        var treads = new ArrayList<WheelTread>();
        collectTreads(treads, sprite(source, 619), new Matrix(layers.get(26).matrix), new int[]{5, 4, 3, 2, 1, 6});
        collectTreads(treads, sprite(source, 496), new Matrix(layers.get(2).matrix), new int[]{7, 6, 5, 4, 3, 2});
        turnWheel(treads, 0);
        return treads;
    }

    private static void collectTreads(List<WheelTread> treads, Timeline rim, Matrix origin, int[] depths) {
        // Hold the exact original rim outline. Only the original tread
        // drawings move. Every child exposure uses this same display list.
        var initial = rim.getFrame(0).layers;
        for (var frame : rim.getFrames()) {
            if (frame != rim.getFrame(0)) {
                frame.layers.clear();
                frame.layers.putAll(initial);
            }
        }
        for (int depth : depths) {
            var layer = initial.get(depth);
            var position = origin.concatenate(new Matrix(layer.matrix));
            treads.add(new WheelTread(layer, origin, position.translateX, position.translateY));
        }
    }

    private static void turnWheel(List<WheelTread> treads, int frame) {
        double phase = (frame % 6) / 6.0;
        double rungOffset = WHEEL_AXLE_SLOPE - WHEEL_RUNG_SLOPE;
        for (int i = 0; i < treads.size(); i++) {
            var tread = treads.get(i);
            var next = treads.get((i + 1) % treads.size());
            double x = tread.x + (next.x - tread.x) * phase - tread.origin.translateX;
            double y = tread.y + (next.y - tread.y) * phase - tread.origin.translateY;
            tread.layer.setMATRIX(new Matrix(new AffineTransform(1, rungOffset, 0, 1, x, y - 240 * rungOffset)).toMATRIX());
        }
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

    private record WheelTread(DepthState layer, Matrix origin, double x, double y) {}
    private record Selection(Timeline timeline, DepthState actor, List<WheelTread> wheel) {}
}
