import type { Exercise, MoveGuide } from "../types";

const g = (instructions: string[], warnings: string[], rules: string[]): MoveGuide => ({ instructions, warnings, rules });

/**
 * Instructions, warnings and rules for every move in EXERCISES, keyed by
 * exercise id. Steps are how to do the move, warnings are who should scale or
 * skip it, and rules are the standards that make a rep count.
 */
export const EXERCISE_GUIDES: Record<string, MoveGuide> = {
  // ---------------- legs ----------------
  squat: g(
    ["Set the bar on your upper back, not your neck, and step back with feet shoulder-width apart.", "Brace your core, sit the hips back and down between your heels until the thighs reach at least parallel.", "Drive through the whole foot and stand tall, keeping the chest up and the knees in line with the toes."],
    ["Skip loaded squats with an acute knee or lower-back injury; use a box squat or goblet squat with light weight instead.", "Never bounce out of the bottom or round the lower back — stop the set when you lose position."],
    ["Hips go below the knee crease to count as a full rep.", "Knees track over the toes; no cave-in, no lifting the heels.", "Rest 2–3 minutes between heavy sets."],
  ),
  goblet: g(
    ["Hold one dumbbell or kettlebell vertically at your chest, elbows pointing down.", "Set the feet shoulder-width, brace, and squat straight down between your knees.", "Drive the floor away and stand tall without letting the chest drop."],
    ["Keep the load light enough that your heels stay down and your back stays upright.", "Stop if the knees roll inward; reduce depth or weight."],
    ["Elbows stay inside the knees at the bottom.", "Full depth with a two-second descent.", "Rest 60–90 seconds between sets."],
  ),
  'front-squat': g(
    ["Rest the bar on the front of your shoulders with the elbows lifted high.", "Brace and sit straight down, keeping the torso as upright as possible.", "Drive up through the feet and keep the elbows lifted for the whole rep."],
    ["Dropping elbows cause the bar to roll forward — stop the set rather than fight it.", "Use light weight first if your wrists or shoulders are stiff."],
    ["Bar stays over mid-foot from start to finish.", "Elbows high at all times.", "Rest 2 minutes between working sets."],
  ),
  'hack-squat': g(
    ["Sit back into the machine with the shoulders under the pads and feet mid-platform.", "Release the safeties, then lower the sled under control until the thighs are parallel.", "Press through the whole foot and stop just short of locking the knees hard."],
    ["Never lock the knees with a bounce at the top.", "Skip or lighten the load with knee pain; keep the knees tracking over the toes."],
    ["Two seconds down, one second up.", "Stop before the lower back rounds off the pad.", "Use the safeties at the end of every set."],
  ),
  'leg-press': g(
    ["Sit with your back and hips flat against the pad and feet shoulder-width on the platform.", "Release the handles and lower the sled until the knees reach about 90 degrees.", "Press through the feet without letting the knees cave in."],
    ["Never let the lower back curl up off the pad at the bottom.", "Do not lock the knees at the top or let the heels lift."],
    ["Stop the descent before the tailbone lifts.", "Feet, knees and hips stay in line.", "Re-engage the safeties when finished."],
  ),
  'wall-sit': g(
    ["Stand with your back against a wall and walk the feet out about two steps.", "Slide down until the thighs are parallel to the floor and the knees are over the ankles.", "Hold, breathing steadily through the brace, then slide back up."],
    ["Shorten the hold or sit less deep with knee pain or high blood pressure.", "Stop if you feel dizzy or the knees hurt — do not push through."],
    ["Back and shoulders stay flat on the wall.", "Hold 30–60 seconds per set.", "Breathe throughout; no holding your breath."],
  ),
  'pistol-squat': g(
    ["Stand on one leg, extend the other leg forward, and reach the arms out for balance.", "Sit back and down slowly, keeping the standing heel planted, onto a box or bench at a height you control.", "Press through the whole foot to stand back up."],
    ["Do not attempt on a cold ankle or knee; build up from box pistols or assisted holds.", "Use a bench height you can control rather than falling to the bottom."],
    ["Heel stays down on the working leg.", "Lower under control for three seconds.", "Two to three sets of 3–6 reps a side is plenty."],
  ),
  rdl: g(
    ["Stand tall holding the bar close to the thighs with soft knees.", "Push the hips back and slide the bar down the legs until you feel a stretch in the hamstrings, around mid-shin.", "Drive the hips forward to return to standing without arching the back."],
    ["Stop lowering when the back wants to round — that is your range for today.", "Start light; this is a hip hinge, not a squat."],
    ["Bar stays in contact with the legs.", "Hips push back before the torso lowers.", "Two to three sets of 8–10 controlled reps."],
  ),
  deadlift: g(
    ["Stand with the bar over mid-foot, feet hip-width, and grip just outside the legs.", "Take the slack out of the bar, brace, and push the floor away while keeping the bar against the legs.", "Stand tall with hips and knees fully extended, then reverse the path to set the bar down."],
    ["Use a lighter load or trap bar if you cannot keep a neutral spine.", "Never bounce the bar off the floor or jerk it with a rounded back. Skip with acute back pain."],
    ["One clean rep is one rep: brace and reset before each pull.", "Bar stays close to the body throughout.", "Rest 2–3 minutes between heavy sets."],
  ),
  'sumo-deadlift': g(
    ["Take a wide stance with toes slightly out and grip the bar inside the legs.", "Pull your chest up, push the knees out, and brace before the pull.", "Drive the feet apart into the floor and stand tall, keeping the bar against the legs."],
    ["Do not let the knees cave inward at any point.", "Warm up the hips thoroughly; go lighter if the groin feels tight."],
    ["Knees push out in the same direction as the toes.", "Hips and shoulders rise together off the floor.", "Reset your brace every rep."],
  ),
  'good-morning': g(
    ["Place a light bar across the upper back and set the feet hip-width.", "With soft knees, hinge the hips back until the torso is near parallel to the floor.", "Squeeze the glutes and return to standing, keeping the spine long."],
    ["Use very light weight — this is a technique and warm-up move, not a strength lift.", "Stop the set if you feel the lower back rounding or pinching."],
    ["Back stays flat throughout the hinge.", "Torso lowers slowly over two to three seconds.", "Three sets of 8–10 light reps."],
  ),
  'glute-bridge': g(
    ["Lie on your back with heels close to the hips, feet flat, arms by your sides.", "Press the feet down, squeeze the glutes and lift the hips until the body forms a straight line.", "Hold for two seconds at the top and lower with control."],
    ["Do not arch the lower back to get higher — stop at a straight line from knees to shoulders.", "Skip with acute lower-back pain."],
    ["Squeeze the glutes at the top for two seconds.", "Ribs stay down; no backbend.", "Two to three sets of 10–15 reps."],
  ),
  'hip-thrust': g(
    ["Sit with your upper back against a bench and the bar across the hips, feet flat and chin tucked.", "Drive through the heels and squeeze the glutes until the hips are level with the shoulders.", "Hold the top for a beat, then lower under control."],
    ["Keep the ribs down; do not hyperextend the lower back at the top.", "Use a pad and check the bar is secure before each set."],
    ["Ribs down and chin tucked at lockout.", "Pause one to two seconds at the top.", "Rest 90 seconds between sets."],
  ),
  'leg-curl': g(
    ["Lie face down on the machine with the pad just above the heels and knees off the edge.", "Curl the heels toward the glutes as far as the machine allows.", "Lower for three seconds until the legs are almost straight."],
    ["Keep the hips pressed into the pad; reduce the load if they lift.", "Stop with sharp pain behind the knee."],
    ["Three seconds down on every rep.", "Hips stay down on the pad.", "Two to three sets of 10–12 reps."],
  ),
  'leg-extension': g(
    ["Sit with the back against the pad and the roller on the front of the ankles.", "Straighten the knees fully and pause for a second at the top.", "Lower slowly until the knees are bent about 90 degrees."],
    ["Use light to moderate weight if you have knee pain and avoid a hard lockout.", "No swinging or bouncing the weight up."],
    ["Pause one second at full extension.", "Two to three seconds on the way down.", "Two to three sets of 10–15 reps."],
  ),
  nordic: g(
    ["Kneel on a pad with the ankles anchored under a bar or held by a partner.", "Keeping hips extended, lower your torso forward as slowly as you can.", "Catch yourself with the hands and push back up to the start."],
    ["This is very demanding on the hamstrings — start with a short range or a band assist.", "Stop at the first sign of cramp or sharp hamstring pain."],
    ["Hips stay extended the whole rep.", "Lower only as far as you can control.", "Two to three sets of 3–6 reps, never to failure."],
  ),
  lunge: g(
    ["Stand tall with a dumbbell in each hand and step forward into a long stride.", "Lower until the front thigh is near parallel and the front shin is vertical.", "Push through the mid-foot of the front leg and step through into the next rep."],
    ["Use bodyweight and shorten the range with knee pain or poor balance.", "Look ahead and keep the torso upright; do not let the front knee collapse inward."],
    ["Front shin stays roughly vertical.", "Back knee lowers close to the floor.", "10–12 steps per leg per set."],
  ),
  bulgarian: g(
    ["Stand a step in front of a bench, place the top of the rear foot on it, and hold dumbbells at your sides.", "Drop straight down until the front thigh is near parallel, keeping most of the weight on the front leg.", "Press through the front foot to stand back up."],
    ["Use bodyweight and a lower box if you are new or have knee or ankle issues.", "Hold a wall or rack for balance if needed — do not rush."],
    ["Front foot stays flat; weight stays on the front leg.", "Torso stays upright, slight forward lean at most.", "Two to three sets of 8–10 reps per side."],
  ),
  'step-up': g(
    ["Hold dumbbells and place the whole of one foot on a sturdy box at knee height.", "Drive through the top foot and stand tall without pushing off the back leg.", "Step down under control and repeat on the same leg."],
    ["Use a lower box if your knee or hip hurts or the box wobbles.", "Keep the knee in line with the toes — no twisting as you step up."],
    ["Whole foot on the box, no pushing off the back leg.", "Control the way down.", "8–10 reps per leg per set."],
  ),
  calf: g(
    ["Stand on the machine with the balls of the feet on the edge of the platform.", "Press up onto the toes as high as you can and pause.", "Lower slowly until the heels are below the platform for a full stretch."],
    ["Skip with an acute Achilles or calf strain.", "Do not bounce at the bottom; reduce the load if you need to bounce."],
    ["Pause at the top, two seconds down.", "Full stretch at the bottom of each rep.", "Three to four sets of 10–15 reps."],
  ),
  'seated-calf': g(
    ["Sit with the knees under the pad and the balls of the feet on the platform.", "Lift the heels as high as possible and hold briefly.", "Lower until the heels drop fully below the platform."],
    ["Ease off with Achilles pain; never force the stretch.", "Keep the load moderate and the reps slow."],
    ["Let the heel drop fully on every rep.", "Pause at the top for one second.", "Three sets of 12–15 reps."],
  ),

  // ---------------- push ----------------
  bench: g(
    ["Lie on the bench with the eyes under the bar, feet planted flat, and grip slightly wider than the shoulders.", "Pull the shoulder blades down and back, unrack the bar and lower it to the lower chest with elbows about 45 degrees.", "Press the bar back up over the shoulders without bouncing it off the chest."],
    ["Always use a spotter or safety arms for heavy sets.", "Stop if you feel shoulder or wrist pain; narrow the grip or reduce the weight."],
    ["Feet planted, no bouncing off the chest.", "Bar touches the lower chest on every rep.", "Rest 2–3 minutes between heavy sets."],
  ),
  'incline-bench': g(
    ["Set the bench to about 30 degrees and lie with the eyes under the bar.", "Lower the bar to the line just below the collarbone, elbows tucked to about 45 degrees.", "Press back up keeping the wrists stacked over the elbows."],
    ["Do not set the bench too steep — it turns the move into a shoulder press and strains the shoulders.", "Use a spotter for heavy sets."],
    ["Bar touches the collarbone line, not the neck.", "Wrists stay stacked over elbows.", "Rest 2 minutes between sets."],
  ),
  'db-press': g(
    ["Sit on a low incline bench with a dumbbell in each hand at the shoulders, palms facing forward.", "Press the dumbbells up over the chest without letting them clash together.", "Lower under control until you feel a stretch across the chest."],
    ["Start light; dumbbells are harder to control than a bar.", "Stop and lower the weight to the thighs carefully at the end of the set — do not drop them from height."],
    ["Control the descent for two to three seconds.", "Wrists stacked over elbows.", "Two to three sets of 8–12 reps."],
  ),
  'machine-chest-press': g(
    ["Adjust the seat so the handles sit at chest height and your shoulders are back against the pad.", "Press the handles forward without locking the elbows hard.", "Return slowly until the hands are just in front of the chest."],
    ["Keep the shoulders down and back — do not let them roll forward at the end of the press.", "Use light weight if you have shoulder pain."],
    ["Handles at chest height.", "Two seconds on the return, no slamming the stack.", "Two to three sets of 10–12 reps."],
  ),
  pushup: g(
    ["Start in a high plank with hands under the shoulders and the body in one straight line.", "Lower the chest to just above the floor with elbows about 45 degrees from the ribs.", "Push the floor away and return to the start, keeping the hips level."],
    ["Elevate the hands on a bench or do them from the knees if the hips sag.", "Stop with sharp wrist or shoulder pain; use handles or fists to keep the wrist straight."],
    ["Chest to the floor, hips in line with the shoulders and heels.", "Squeeze the glutes throughout.", "Two to three sets of 8–15 clean reps."],
  ),
  'decline-pushup': g(
    ["Place the feet on a box and the hands on the floor under the shoulders.", "Lower the chest toward the floor, keeping the body in one straight line.", "Press back up without letting the hips drop."],
    ["The higher the feet, the harder it gets; skip if you have shoulder or wrist pain.", "Return to a regular push-up if the lower back starts to sag."],
    ["Body stays in one line from heels to head.", "Chest reaches about a fist from the floor.", "Two to three sets of 6–12 reps."],
  ),
  'diamond-pushup': g(
    ["Make a diamond with the hands under the chest, thumbs and index fingers touching.", "Lower the chest toward the hands with the elbows close to the ribs.", "Press back up without letting the elbows flare out."],
    ["This puts extra load on the elbows and wrists — use a raised surface or do fewer reps if they hurt.", "Keep the hips level; do not let them sag."],
    ["Elbows brush the ribs on the way down and up.", "Chest touches the hands.", "Two to three sets of 5–10 reps."],
  ),
  'pike-pushup': g(
    ["Start in a push-up position, then walk the feet in and lift the hips high so the body forms an upside-down V.", "Bend the elbows and lower the crown of your head toward the floor between the hands.", "Press back up through the whole hand without shrugging."],
    ["Build up slowly; skip or use a wall version with neck or shoulder problems.", "Do not let the head drop straight down onto the floor — keep the neck relaxed."],
    ["Hips stay high throughout the rep.", "Head lowers between the hands, not in front of them.", "Two to three sets of 5–10 reps."],
  ),
  'cable-fly': g(
    ["Set the pulleys so the handles are at chest height and stand in the middle with one foot forward.", "With soft elbows, bring the hands together in front of the chest in a wide hugging arc.", "Pause for a second, then open the arms slowly until you feel a stretch across the chest."],
    ["Do not let the shoulders roll forward or the elbows lock.", "Choose a light weight — this is an isolation move."],
    ["Soft elbows; hug a tree, do not press.", "Pause one second at the squeeze.", "Two to three sets of 10–15 reps."],
  ),
  'pec-deck': g(
    ["Sit with the back against the pad and elbows at chest height on the handles.", "Bring the handles together in front of the chest and squeeze for a second.", "Open slowly until you feel a stretch, then repeat."],
    ["Skip with a shoulder injury; keep the elbows slightly soft at the widest point.", "Do not slam the weight stack."],
    ["Elbows stay at chest height.", "Two seconds to open on every rep.", "Two to three sets of 10–12 reps."],
  ),
  ohp: g(
    ["Stand with the bar at shoulder height, hands just outside the shoulders, and squeeze the glutes.", "Move the head back slightly, then press the bar straight up until the arms lock over the mid-foot.", "Lower the bar back to the shoulders under control."],
    ["Do not lean back to press the weight — reduce the load if the ribs flare.", "Skip heavy overhead work with shoulder or neck pain."],
    ["Ribs stay down and glutes stay squeezed.", "Bar travels over mid-foot at lockout.", "Rest 2 minutes between sets."],
  ),
  'db-shoulder-press': g(
    ["Sit or stand tall with dumbbells at shoulder height, palms facing forward.", "Press the dumbbells up and slightly inward until the arms are nearly straight.", "Lower under control back to the shoulders."],
    ["Keep the ribs down — do not turn it into an incline press.", "Use light weight if your shoulders pinch overhead."],
    ["Do not lean back.", "Wrists stacked over elbows.", "Two to three sets of 8–12 reps."],
  ),
  'arnold-press': g(
    ["Start with dumbbells in front of the shoulders, palms facing you.", "Rotate the palms outward as you press the weights overhead.", "Reverse the rotation as you lower back to the start."],
    ["Use light weight; the rotation adds shoulder stress.", "Stop with any pinching in the front of the shoulder."],
    ["Smooth rotation, no shrug.", "Press fully overhead and lower fully.", "Two to three sets of 8–12 reps."],
  ),
  'landmine-press': g(
    ["Kneel or stand facing the end of a barbell set in a landmine attachment, holding the bar end at shoulder height with one hand.", "Press it up and forward at an angle while keeping the hips square.", "Lower back to the shoulder under control."],
    ["Keep the band of the core braced and resist twisting.", "Use a light bar if you have shoulder stiffness."],
    ["Hips stay square to the front.", "Press along the bar line, not straight up.", "Two to three sets of 6–10 reps per arm."],
  ),
  'handstand-pushup-wall': g(
    ["Kick or walk up to a wall handstand with the hands shoulder-width and about a forearm's length from the wall.", "Brace hard, then lower the head slowly toward the floor.", "Press through the whole hand back to the top position."],
    ["Learn against a wall with a spotter and build up from pike push-ups first.", "Skip with any history of neck, shoulder or blood-pressure problems."],
    ["Brace before every descent.", "Lower slowly — never drop onto the head.", "Two to three sets of 3–6 reps."],
  ),
  dip: g(
    ["Grip parallel bars and lift yourself to straight arms with the shoulders down.", "Lean slightly forward and lower until the elbows are about 90 degrees.", "Press back up without shrugging or locking hard."],
    ["Do not go deeper than 90 degrees at the elbows — that is where shoulder strain happens.", "Use a band or an assisted dip machine if you cannot control the descent."],
    ["Stop at 90-degree elbows.", "Shoulders stay away from the ears.", "Two to three sets of 5–10 reps."],
  ),
  'close-grip-bench': g(
    ["Lie on the bench and grip the bar about shoulder-width, wrists straight.", "Lower the bar to the lower chest with elbows tucked close to the body.", "Press straight back up to lockout over the shoulders."],
    ["Do not grip too narrow — hands shoulder-width is as close as you need.", "Use a spotter for heavy sets."],
    ["Elbows tucked; bar path stays vertical.", "Bar touches the lower chest.", "Two to three sets of 6–10 reps."],
  ),
  'skull-crusher': g(
    ["Lie on a bench and hold a bar or dumbbells over the shoulders with the elbows straight.", "Keeping the upper arms still, bend the elbows and lower the weight to the forehead line.", "Extend the elbows to press back to the start."],
    ["Start light; this is hard on the elbows.", "Do not let the upper arms drift back and turn it into a pullover."],
    ["Upper arms stay still.", "Three seconds to lower each rep.", "Two to three sets of 8–12 reps."],
  ),
  'overhead-triceps': g(
    ["Hold one dumbbell overhead with both hands, elbows pointing up.", "Lower the weight behind your head by bending the elbows, keeping them close to the head.", "Extend the elbows fully to return to the top."],
    ["Keep the ribs down — do not arch the lower back to press.", "Skip with elbow or shoulder pain."],
    ["Ribs down, no arch.", "Elbows close to the head the whole rep.", "Two to three sets of 10–12 reps."],
  ),
  lateral: g(
    ["Stand tall with dumbbells at your sides and a slight bend in the elbows.", "Lead with the elbows and lift the weights out to the sides, stopping at shoulder height.", "Lower slowly with control."],
    ["Use light weight and stop at shoulder height — higher strains the shoulder.", "No swinging the torso to lift the weight."],
    ["Pinkies slightly up, weights stop at shoulder height.", "Two seconds down on every rep.", "Two to three sets of 12–15 reps."],
  ),
  'rear-delt-fly': g(
    ["Hold light dumbbells and hinge forward until the torso is near parallel, back flat.", "With soft elbows and thumbs down, sweep the arms out wide to shoulder height.", "Lower slowly back to the start."],
    ["Use light weight — the rear shoulders are small muscles.", "Keep the back flat; do not round or bounce."],
    ["Thumbs down, soft elbows.", "Sweep wide; no swinging.", "Two to three sets of 12–15 reps."],
  ),

  // ---------------- pull ----------------
  pullup: g(
    ["Hang from the bar with palms facing away and hands just wider than the shoulders.", "Pull your shoulder blades down, then drive the elbows toward the ribs until the chest reaches the bar.", "Lower slowly to a full dead hang under control."],
    ["Use a band, an assisted machine or slow negatives if you cannot do one clean rep.", "Skip with shoulder pain; never drop suddenly from the top."],
    ["Start each rep from a dead hang.", "Chest to the bar — half reps do not count.", "No kipping or swinging."],
  ),
  'chin-up': g(
    ["Hang with palms facing you, hands shoulder-width.", "Pull the elbows down and back until the chin is clearly over the bar.", "Lower with control until the arms are fully straight."],
    ["Use a band or negatives if you are not there yet.", "Stop with elbow or shoulder pain."],
    ["Full hang at the bottom, chin over the bar at the top.", "No kipping.", "Two to three sets of 4–10 reps."],
  ),
  'lat-pulldown': g(
    ["Sit with the thighs anchored and grip the bar wider than shoulder-width.", "Keep the chest tall and pull the bar down to the collarbone, leading with the elbows.", "Return the bar slowly until the arms are straight and the lats stretch."],
    ["Do not pull the bar behind your neck.", "Use light weight if you have to lean far back to move it."],
    ["Bar comes to the collarbone, never behind the neck.", "Three seconds on the way up.", "Two to three sets of 10–12 reps."],
  ),
  'straight-arm-pulldown': g(
    ["Stand facing a high cable with arms straight and a slight bend in the elbows.", "Keeping the arms long, sweep the bar down to the thighs.", "Let the bar rise slowly back overhead until you feel a stretch in the lats."],
    ["Use light weight — elbows must stay soft.", "Stop if the lower back arches to help."],
    ["Feel the lats, not the arms.", "Arms stay long and elbows in the same soft bend.", "Two to three sets of 12–15 reps."],
  ),
  row: g(
    ["Hinge forward to about 45 degrees with a flat back, bar hanging at arm's length.", "Pull the bar to the belly button, squeezing the shoulder blades together.", "Lower under control without letting the torso rise."],
    ["Keep the back flat — no yanking with a rounded spine.", "Use light weight if you cannot keep the torso still."],
    ["Torso stays still throughout the set.", "Bar touches the belly button.", "Two to three sets of 8–10 reps."],
  ),
  'db-row': g(
    ["Place one hand and knee on a bench with the other foot on the floor and the back flat.", "Pull the dumbbell up so the elbow goes past the ribs toward the hip.", "Lower slowly until the arm is straight and the shoulder blade reaches forward."],
    ["Do not twist or heave with the torso.", "Keep the neck in line with the spine — look at the floor."],
    ["Elbow past the ribs, not just to the chest.", "Torso does not twist.", "Two to three sets of 10–12 reps per arm."],
  ),
  't-bar-row': g(
    ["Straddle the bar with knees soft, hinge forward and grip the handles.", "Keep the chest up and pull the weight to the sternum.", "Squeeze the shoulder blades, then lower slowly."],
    ["Keep the back flat; reduce the weight if the torso rises or rounds.", "Breathe out on the pull, in on the way down — do not hold your breath."],
    ["Pull to the sternum.", "Squeeze the blades for one second.", "Two to three sets of 8–12 reps."],
  ),
  'seated-cable-row': g(
    ["Sit with the feet on the platform, knees soft and the chest tall, holding the handle at arm's length.", "Pull the handle to the belly button, elbows brushing the hips.", "Pause, then return slowly without leaning forward and back."],
    ["Do not rock the torso to move the weight.", "Keep the shoulders down; skip with lower-back pain."],
    ["No rocking back.", "Pause one second at the ribs.", "Two to three sets of 10–12 reps."],
  ),
  'inverted-row': g(
    ["Set a bar at about waist height and lie underneath, gripping slightly wider than shoulder-width.", "Keep the body straight from head to heels and pull the chest to the bar, squeezing the glutes.", "Lower slowly until the arms are fully straight."],
    ["Raise the bar or bend the knees if you cannot keep the body straight.", "Do not drop to the bottom — lower with control."],
    ["Body stays in one straight line.", "Chest touches the bar.", "Two to three sets of 6–12 reps."],
  ),
  'face-pull': g(
    ["Set a rope attachment at about upper-chest to face height and step back with arms straight.", "Pull the rope to your forehead, elbows high and thumbs pointing back.", "Squeeze the rear shoulders for a second, then return slowly."],
    ["Use light weight — swinging heavy weight defeats the purpose.", "Keep the neck relaxed; do not shrug."],
    ["High elbows, rope to the forehead.", "Squeeze for one second, then return slowly.", "Two to three sets of 15–20 reps."],
  ),
  shrug: g(
    ["Stand tall holding a bar at arm's length in front of the thighs.", "Lift the shoulders straight up toward the ears and pause at the top.", "Lower slowly back to the start."],
    ["Do not roll the shoulders — that adds strain with no benefit.", "Use straps or moderate weight if the grip gives out first."],
    ["Pause at the top for one second.", "Arms stay straight.", "Two to three sets of 10–15 reps."],
  ),
  curl: g(
    ["Stand tall with dumbbells at your sides, palms facing forward, elbows pinned to the ribs.", "Curl the weights up to shoulder height without swinging.", "Lower for three seconds until the arms are straight."],
    ["No swinging the torso or elbows drifting forward.", "Use light weight if you have elbow or wrist pain."],
    ["Elbows pinned, no swing.", "Three seconds down on every rep.", "Two to three sets of 10–12 reps."],
  ),
  'hammer-curl': g(
    ["Hold dumbbells at your sides with palms facing each other and elbows pinned.", "Curl up to shoulder height keeping the thumbs up and the wrists neutral.", "Lower slowly to a full stretch."],
    ["Avoid swinging; keep the shoulders relaxed.", "Stop with elbow pain."],
    ["Thumbs up the whole way.", "Elbows stay still.", "Two to three sets of 10–12 reps."],
  ),
  'preacher-curl': g(
    ["Sit at the preacher bench with the backs of the upper arms flat on the pad.", "Curl the weight up to just short of vertical and squeeze.", "Lower slowly to a full stretch without bouncing."],
    ["Do not bounce out of the bottom — it is hard on the elbows.", "If you use a bar, keep the thumbs around it."],
    ["Armpits stay on the pad.", "Lower to a full stretch, no bounce.", "Two to three sets of 10–12 reps."],
  ),
  'cable-curl': g(
    ["Stand a step back from a low cable, holding the bar at arm's length with palms up.", "Curl the bar up with elbows still and the torso upright.", "Lower slowly under constant tension."],
    ["Do not let the weight drag you forward.", "Use light weight if the elbows hurt."],
    ["Elbows stay still.", "Two seconds down on every rep.", "Two to three sets of 10–15 reps."],
  ),
  'band-pull-apart': g(
    ["Hold a band with straight arms at chest height, hands slightly wider than the shoulders.", "Pull the band apart to your chest, squeezing the shoulder blades together.", "Return slowly to the start with straight arms."],
    ["Use a band light enough to move without shrugging.", "Keep the ribs down; do not arch the back."],
    ["Arms stay straight.", "Squeeze the blades for one second.", "Two to three sets of 15–20 reps."],
  ),

  // ---------------- core ----------------
  plank: g(
    ["Rest on your forearms and toes with elbows under the shoulders and feet hip-width.", "Squeeze the glutes, tuck the ribs down and hold the body in one straight line.", "Breathe steadily through the brace for the whole hold."],
    ["Drop to the knees if the hips sag or the lower back starts to ache.", "Stop if you feel sharp shoulder or neck pain."],
    ["Heels, hips and head stay in one line.", "Hold 20–60 seconds; quality beats duration.", "Breathe throughout — no holding your breath."],
  ),
  'side-plank': g(
    ["Lie on one side with the elbow under the shoulder and the forearm on the floor.", "Lift the hips so the body forms a straight line from head to feet, stacking the shoulder over the elbow.", "Hold, then lower under control and switch sides."],
    ["Do the move from the bottom knee with knees bent if the hips sag.", "Stop with shoulder pain."],
    ["Do not let the hips sag or roll forward.", "Hold 15–40 seconds each side.", "Two to three sets per side."],
  ),
  'hollow-hold': g(
    ["Lie on your back and press the lower back firmly into the floor.", "Lift the shoulders and legs a little so the arms reach past the ears and the body makes a banana shape.", "Hold while keeping the lower back pressed down, then lower slowly."],
    ["Bend the knees or keep the arms by the sides if the lower back lifts off the floor.", "Skip with neck pain; keep the chin tucked."],
    ["Lower back stays glued to the floor.", "Shorter holds with a better shape beat long sloppy ones.", "Hold 15–30 seconds, two to three sets."],
  ),
  deadbug: g(
    ["Lie on your back with arms up and knees bent at 90 degrees over the hips.", "Press the lower back down and reach one arm and the opposite leg out long and slow.", "Exhale, return to the start, and repeat on the other side."],
    ["Do not let the lower back arch off the floor — shorten the reach if it does.", "Keep it slow and controlled; no rushing."],
    ["Lower back glued down.", "Exhale as you reach.", "8–10 slow reps per side."],
  ),
  'bird-dog': g(
    ["Start on hands and knees with wrists under the shoulders and knees under the hips.", "Reach one arm and the opposite leg out until they are level with the torso.", "Pause for two seconds, return, and repeat on the other side."],
    ["Keep the hips level — do not let one side tip.", "Move slowly; no swinging the limbs."],
    ["Pause two seconds at full reach.", "Hips stay level.", "8–10 reps per side."],
  ),
  'leg-raise': g(
    ["Hang from a bar or hold a captain's chair with the shoulders pulled down.", "Curl the pelvis up to lift the legs toward the bar without swinging.", "Lower slowly until the body is straight."],
    ["Use knee raises or captain's chair supports if you cannot stop from swinging.", "Skip with shoulder or lower-back pain."],
    ["Posterior tilt at the top — no just-swinging legs.", "Lower slowly, no swinging.", "Two to three sets of 6–12 reps."],
  ),
  'cable-crunch': g(
    ["Kneel in front of a high cable holding a rope beside your ears and set the hips.", "Curl the ribs toward the pelvis, rounding the spine, keeping the hips still.", "Return under control until you feel the abs stretch."],
    ["Round the spine, do not hinge at the hips.", "Use moderate weight; this is hard on the lower back if you pull with the hips."],
    ["Hips stay still.", "Round the spine, do not hinge.", "Two to three sets of 10–15 reps."],
  ),
  'ab-wheel': g(
    ["Kneel with the wheel under the shoulders and ribs tucked down.", "Roll forward as far as you can control while keeping the back flat.", "Pull back with the abs to return to the start."],
    ["Stop before the lower back arches — use a shorter range or a wall as a stopper.", "Skip with lower-back pain."],
    ["Lower back stays flat.", "Stop the moment control is lost.", "Two to three sets of 5–10 reps."],
  ),
  'bicycle-crunch': g(
    ["Lie on your back with hands lightly behind the head and legs lifted in a table-top position.", "Bring one shoulder to the opposite knee while extending the other leg.", "Switch sides slowly in a pedalling rhythm."],
    ["Do not pull on the neck — keep the hands light.", "Slow down if the lower back lifts off the floor."],
    ["Do not yank the neck.", "Slow, controlled reps each side.", "10–12 reps per side."],
  ),
  'russian-twist': g(
    ["Sit with the knees bent and the chest tall, leaning back slightly to find your balance.", "Rotate from the ribs to tap the hands beside one hip.", "Turn back through the centre to the other side under control."],
    ["Keep the feet down if the lower back rounds.", "Do not swing the arms; rotate slowly."],
    ["Rotate from the ribs, chest tall.", "Feet can stay down.", "10–12 each side."],
  ),
  pallof: g(
    ["Stand side-on to a cable at chest height holding the handle with both hands in front of the chest.", "Press the handle straight out from the chest while resisting the pull to rotate.", "Hold for a second, then bring it back slowly."],
    ["Keep the hips square and the ribs down.", "Use light weight if you cannot stop the torso twisting."],
    ["Hips square to the front.", "Hold the press for one second.", "Two to three sets of 8–10 reps per side."],
  ),
  'mountain-climber': g(
    ["Start in a high plank with hands under the shoulders.", "Drive one knee and then the other toward the chest with quick, controlled feet.", "Keep the hips low and steady for the whole set."],
    ["Slow down or do them standing if the hips bounce up and down.", "Stop with wrist or shoulder pain."],
    ["Shoulders stay over the hands.", "Hips stay low and level.", "20–40 seconds per set."],
  ),
  'farmers-carry': g(
    ["Hold a heavy dumbbell in each hand and stand tall with the ribs down.", "Walk with short, steady steps for the set distance or time.", "Set the weights down deliberately at the end."],
    ["Put the weights down if the grip is failing — do not drop them on your feet.", "Keep the shoulders back; do not lean to one side."],
    ["Stand tall, ribs down; do not lean.", "Walk 20–40 metres or 30–45 seconds per set.", "Three to four sets."],
  ),
  'suitcase-carry': g(
    ["Hold one heavy dumbbell at your side and stand tall with the shoulders level.", "Walk with short steps while resisting the urge to lean toward the weight.", "Switch hands and repeat."],
    ["Use a weight you can hold without tilting; set it down carefully.", "Stop when the grip fails."],
    ["Shoulders stay level.", "Engage the free-side obliques.", "30–40 seconds per side, three sets."],
  ),

  // ---------------- cardio ----------------
  treadmill: g(
    ["Warm up with two minutes of easy walking, then set a pace you can repeat.", "Run 30 seconds hard, then 90 seconds easy.", "Repeat for the planned rounds and finish with two minutes of easy walking."],
    ["Clip on the safety key and start slower than you think you need.", "Do not sprint near the front of the belt and do not hold the rails."],
    ["30 seconds hard, 90 seconds easy.", "Keep it repeatable, not reckless.", "Hold the same pace for all rounds."],
  ),
  'incline-walk': g(
    ["Start at a flat or low incline and build up to 10–12 percent.", "Walk with short, quick steps and arms swinging naturally.", "Stand tall the whole time without holding the rails."],
    ["Hold the rails or lower the incline if you feel off balance.", "Stop with calf or Achilles pain."],
    ["10–12 percent incline.", "No holding the rails.", "20–40 minutes at a brisk pace."],
  ),
  bike: g(
    ["Set the saddle so the knee is slightly bent at the bottom of the pedal stroke.", "Warm up for three minutes, then pedal at a steady cadence of about 85 rpm.", "Spin easily for the last two minutes to cool down."],
    ["Adjust the saddle before you start; knee pain usually means the saddle is too low.", "Do not pedal with the toes only."],
    ["Knee tracks over the foot.", "Steady cadence around 85 rpm.", "20–45 minutes at a conversational pace."],
  ),
  rower: g(
    ["Strap the feet in, sit tall and grip the handle with straight arms.", "Drive with the legs first, then lean back slightly and pull the handle to the ribs.", "Reverse the order: arms, hips, then legs."],
    ["Keep the back flat; do not round and yank with the arms.", "Reduce the drag or pace if you feel lower-back strain."],
    ["Legs, then hips, then arms; reverse on the way back.", "Drive with the legs first.", "5–20 minutes or 5–8 intervals of 60 seconds."],
  ),
  'jump-rope': g(
    ["Hold the handles at hip height with elbows close to the sides.", "Turn the rope with the wrists and make small hops on soft knees.", "Land quietly on the balls of the feet and keep the shoulders relaxed."],
    ["Use a cushioned surface and skip with calf, ankle or shin pain.", "Stop if the calves tighten sharply."],
    ["Small hops, soft knees.", "Wrists do the turning, not the arms.", "30–90 second sets with rest in between."],
  ),
  'stair-climb': g(
    ["Step on with the whole foot and stand tall, lightly touching the rails only for balance.", "Climb at a steady pace without leaning on the rails.", "Slow down for the last minute to cool off."],
    ["Hold the rails if you feel dizzy.", "Skip with knee or ankle pain."],
    ["Do not lean on the rails.", "Full foot on each step.", "10–20 minutes at a steady pace."],
  ),
  elliptical: g(
    ["Step on and start pedalling at a low resistance.", "Use a long stride with a relaxed grip and upright posture.", "Build the resistance to a moderate effort and hold a steady breathing rhythm."],
    ["Hold the moving handles and do not lock the knees hard.", "Reduce the resistance if you feel knee or hip pain."],
    ["Steady breathing.", "Long, smooth stride.", "20–40 minutes."],
  ),
  sprint: g(
    ["Warm up thoroughly for ten minutes, including easy jogging and leg swings.", "Sprint uphill hard for 8–10 seconds with tall posture.", "Walk back down for full recovery before the next rep."],
    ["Sprint on a hill or soft surface, not on concrete, and never sprint cold.", "Stop immediately with any hamstring tightness or sharp pain."],
    ["8–10 seconds hard per rep.", "Full recovery: walk back between reps.", "6–10 reps is a full session."],
  ),
  burpee: g(
    ["Stand tall, squat down and place the hands on the floor.", "Kick or step back to a plank, step or jump the feet back in, then stand up.", "Finish with a jump or a tall stand, landing softly on bent knees."],
    ["Step back and forward instead of jumping if your knees or back complain.", "Use a raised surface for the hands if the wrists hurt."],
    ["Chest to the floor at the bottom.", "Land soft.", "Keep a pace you can hold for every rep."],
  ),
  'box-jump': g(
    ["Stand facing a sturdy box at a height you can land on softly with knees bent.", "Dip and swing the arms, then jump onto the box landing with both feet quietly.", "Stand tall, then step down one foot at a time."],
    ["Choose a box that does not move and never jump down onto concrete.", "Step down — do not jump down, it is hard on the Achilles and knees."],
    ["Land quietly with soft knees.", "Step down, never jump down.", "Three to five sets of 5–8 reps."],
  ),
  'kettlebell-swing': g(
    ["Stand with the bell on the floor in front of you, hinge at the hips and grip the handle with both hands.", "Hike the bell back between the legs, then snap the hips forward to float the bell to chest height.", "Let the bell fall back into the hinge and repeat on the next snap."],
    ["This is a hip hinge, not a squat or a shoulder lift — learn the pattern with a light bell.", "Stop if the lower back rounds or aches; use a lighter bell."],
    ["Bell floats to chest height; the arms are ropes.", "Hinge and snap the hips every rep.", "Three to five sets of 10–15 reps."],
  ),
  'battle-ropes': g(
    ["Hold one rope end in each hand, feet hip-width, with a quarter-squat and a braced trunk.", "Make quick alternating waves with the arms while keeping the hips still.", "Hold the pace for the set time and rest fully between sets."],
    ["Stop the set if the lower back rounds or the shoulders shrug up.", "Skip with shoulder or lower-back pain."],
    ["Brace the trunk; hips stay still.", "Alternating waves for 20–40 seconds.", "Four to six sets with rest between."],
  ),
  swimming: g(
    ["Warm up with two easy lengths and get your face in the water and exhale under it.", "Swim at an easy pace, rotating from the hips and reaching long on each stroke.", "Cool down with two easy lengths."],
    ["Never swim alone in open water; always know the depth.", "Stop and rest if you feel breathless, cold or dizzy."],
    ["Easy pace, long exhale under water.", "Rotate from the hips.", "Swim in lanes or within your depth."],
  ),
  walking: g(
    ["Start at an easy pace for the first two minutes.", "Pick up to a brisk pace where you can still talk but not sing, arms swinging.", "Finish with two minutes of easy walking."],
    ["Choose a route with safe pavements and crossings; wear visible clothes in low light.", "Stop with chest pain, dizziness or unusual breathlessness and seek help."],
    ["30–45 minutes at a brisk pace.", "Arms swing naturally, phone in pocket.", "Aim for the same time most days."],
  ),

  // ---------------- mobility ----------------
  'hip-flow': g(
    ["Start in a 90/90 position with both knees bent at right angles on the floor.", "Slowly switch sides, then move into a deep squat hold and a pigeon position.", "Breathe slowly in each position and move only as far as feels comfortable."],
    ["Move slowly, no bouncing, and stop short of any pinching in the front of the hip.", "Use cushions under the hips if the knees or hips are stiff."],
    ["Move slowly, no bouncing.", "Two to three rounds of 30–45 seconds per position.", "Breathe out as you settle deeper."],
  ),
  thoracic: g(
    ["Kneel with the hips back and one hand behind the head, elbow pointing at the floor.", "Open the chest and follow the elbow with your eyes as you rotate upward.", "Pause at the top, exhale, and return slowly."],
    ["Keep the lower back still — the movement should come from the upper back.", "Stop if the neck or lower back hurts."],
    ["Exhale into the rotation.", "8–10 slow reps per side.", "Follow your elbow with your eyes."],
  ),
  hamstring: g(
    ["Sit or stand with one leg out and the toes pointing up.", "Hinge from the hips with a flat back until you feel a stretch behind the thigh.", "Hold 30–45 seconds while breathing slowly, then switch legs."],
    ["Soften the knee if the hands cannot reach the foot with a flat back.", "Never bounce; stop with any sharp or electric pain."],
    ["Toes up, back flat.", "Hold 30–45 seconds each side.", "Breathe slowly, no bouncing."],
  ),
  'cat-cow': g(
    ["Start on hands and knees with a flat back.", "Inhale as you drop the belly and lift the chest and tailbone (cow).", "Exhale as you round the spine and tuck the chin (cat); move one vertebra at a time."],
    ["Move only as far as is comfortable; skip if there is acute back pain.", "Keep the elbows soft and the neck relaxed."],
    ["Move with the breath, slow and full.", "8–12 slow reps.", "One vertebra at a time."],
  ),
  'world-greatest': g(
    ["Step into a deep lunge with both hands on the floor inside the front foot.", "Drop the back knee if needed and rotate the inside arm up toward the ceiling, following the hand.", "Return the hand down and move through to the other side."],
    ["Use the back knee down if the hips or hamstrings are tight.", "Move slowly and stop with any knee pinching."],
    ["One breath per position.", "5 reps per side.", "Keep the front foot flat."],
  ),
  'couch-stretch': g(
    ["Kneel in front of a wall or couch with the front foot flat and the back shin against the wall.", "Squeeze the back glute and lift the chest, keeping the hips square.", "Hold 60–90 seconds, breathing slowly, then switch sides."],
    ["This is intense for the hip flexors — back off if the lower back starts to arch.", "Skip with knee pain; pad the back knee."],
    ["60–90 seconds a side.", "Squeeze the back glute, stay tall.", "Do not arch the lower back."],
  ),
  'calf-stretch': g(
    ["Stand facing a wall with one foot back and the heel down, toes pointing forward.", "Lean into the wall with the back knee straight until you feel a stretch through the calf.", "Hold 45 seconds, then repeat with the back knee slightly bent."],
    ["Keep the heel down and the toes pointing forward — do not roll to the outside of the foot.", "Stop with sharp pain."],
    ["Toes pointing forward, heel down.", "Hold 45 seconds each calf.", "Then repeat with the knee slightly bent."],
  ),
  'shoulder-dislocate': g(
    ["Hold a band or towel wide with straight arms in front of the hips.", "Slowly raise the arms overhead and behind you as far as comfortable.", "Return the same way without letting the ribs flare."],
    ["Widen the grip if the shoulders pinch or the arms have to bend.", "Keep the ribs down; stop with any pinching."],
    ["Wide grip, slow circles.", "Keep the ribs down.", "8–10 slow reps."],
  ),
  'neck-cars': g(
    ["Sit or stand tall with the shoulders relaxed.", "Make small, slow circles with the nose, keeping the range comfortable.", "Switch direction after a few circles."],
    ["Never force the range and never roll the head back fast.", "Stop at once if anything pinches, tingles or feels dizzy."],
    ["Small, slow circles.", "Never force the range.", "5 circles each direction."],
  ),
  'ankle-mobility': g(
    ["Stand facing a wall with the toes a few centimetres away and the heel down.", "Drive the knee forward over the toes to touch the wall without lifting the heel.", "Return slowly and repeat before moving the foot back a little."],
    ["Keep the heel down — reduce the distance to the wall if it lifts.", "Stop with ankle pain."],
    ["10 slow reps a side.", "Heel stays down.", "Knee tracks over the toes, not inward."],
  ),

  // ---------------- yoga ----------------
  'down-dog': g(
    ["Start on hands and knees with hands slightly ahead of the shoulders and feet hip-width.", "Lift the hips up and back so the body forms an upside-down V, keeping a long spine.", "Press the floor away, draw the shoulders from the ears, and breathe for 5–10 breaths."],
    ["Bend the knees freely to keep the spine long, especially with tight hamstrings.", "Skip or use a wall version with wrist pain; keep the head relaxed between the arms."],
    ["Spine stays long before the heels reach the floor.", "Bend the knees if needed.", "Hold 30–60 seconds, breathing slowly."],
  ),
  'yoga-mountain': g(
    ["Stand with the feet together or hip-width apart, weight even across each foot.", "Lengthen the tailbone down, lift the chest and let the arms rest by your sides.", "Lift the crown of the head and breathe slowly and evenly."],
    ["Stand near a wall if you feel unsteady.", "Keep the knees soft, never locked."],
    ["Crown of the head lifts.", "Weight even on both feet.", "5–10 slow breaths."],
  ),
  'yoga-low-lunge': g(
    ["Start on hands and knees, step one foot forward between the hands, and lower the back knee to the mat.", "Bring the hips forward until the front knee is over the ankle, squeezing the back glute.", "Lift the chest, reach the arms up if it feels stable, and breathe."],
    ["Pad the back knee and shorten the stance if the hips feel pinched.", "Keep the front knee behind the toes if it complains."],
    ["Front knee over the ankle.", "Squeeze the back glute.", "Hold 5 breaths, then switch sides."],
  ),
  'yoga-cobra': g(
    ["Lie face down with the legs extended and the hands beside the ribs.", "Press the palms down, draw the shoulders back and lift the chest only as high as is comfortable.", "Keep the elbows soft, the neck long and breathe steadily."],
    ["Skip or keep it very low with lower-back pain or pregnancy.", "Do not force the height — the elbows stay soft, not locked."],
    ["Elbows stay soft, not locked.", "Shoulders roll back and down.", "Hold 3–5 breaths."],
  ),
  'yoga-warrior1': g(
    ["From a lunge, step the back foot in at about 45 degrees and turn the hips square to the front.", "Bend the front knee over the ankle and press the back inner thigh forward.", "Lift the arms overhead, keep the ribs down and breathe."],
    ["Shorten the stance or keep the hands on the hips if the hips or shoulders feel strained.", "Stop with knee pain."],
    ["Front knee over the ankle, back foot at 45 degrees.", "Hips square to the front.", "Hold 5 breaths each side."],
  ),
  'yoga-warrior2': g(
    ["Step the feet wide, turn the front toes out 90 degrees and the back toes in slightly.", "Bend the front knee over the second toe with the front thigh near parallel and arms level.", "Gaze over the front hand and hold, keeping the torso upright."],
    ["Keep the front knee behind the toes if it hurts; shorten the stance.", "Do not let the back shoulder drop."],
    ["Front knee tracks over the second toe.", "Arms level, torso upright.", "Hold 5 breaths each side."],
  ),
  'yoga-triangle': g(
    ["Stand with a wide stance, front toes forward and back toes in.", "Hinge from the front hip, reach the front hand down the shin and the top arm straight up.", "Keep both sides of the waist long and look straight ahead or up."],
    ["Rest the hand on a block or the shin, never press on the knee.", "Stop with hamstring or lower-back pain."],
    ["Keep both sides of the waist long.", "Hand on the shin or a block, not the knee.", "Hold 5 breaths each side."],
  ),
  'yoga-tree': g(
    ["Stand tall and root the standing foot, fixing your gaze on a point ahead.", "Place the other foot on the shin or thigh — never on the knee — and press the foot into the leg.", "Bring the palms together at the chest and hold, using a wall if needed."],
    ["Never place the foot on the knee joint.", "Come out slowly if you wobble; use a wall or keep the toes on the floor."],
    ["Foot on the shin or thigh, never the knee.", "Find a fixed point to look at.", "Hold 5–8 breaths each side."],
  ),
  'yoga-bridge': g(
    ["Lie on your back with the heels close to the hips and the feet flat.", "Press the feet down, lift the hips and roll the shoulders under to lift the chest.", "Hold, breathing steadily, then lower one vertebra at a time."],
    ["Skip with neck pain or recent neck injury; keep the chin slightly lifted off the chest.", "Stop with lower-back pain."],
    ["Lift the chest, not just the hips.", "Shoulders roll under, chin off the chest.", "Hold 3–5 breaths, two to three rounds."],
  ),
  'yoga-fold': g(
    ["Sit with the legs straight and the spine long, toes pointing up.", "Hinge from the hips and reach toward the feet, folding only as far as the spine can stay long.", "Soften the knees and breathe slowly into the back."],
    ["Soften the knees freely; loop a strap around the feet if you cannot reach.", "Do not round the back or bounce to get lower."],
    ["Soften the knees if needed.", "Hinge from the hips, spine long.", "Hold 5–8 breaths."],
  ),
  'yoga-butterfly': g(
    ["Lie on your back, bring the soles of the feet together and let the knees open wide.", "Place one hand on the belly and one on the chest, or rest the hands on the thighs.", "Let gravity open the hips and breathe slowly for 1–2 minutes."],
    ["Place cushions under the knees if the hips or inner thighs feel strained.", "Back off if you feel pinching in the hips or knees."],
    ["Let gravity do the work — no pressing the knees down.", "Hold 1–2 minutes.", "Long, slow breaths."],
  ),
  'yoga-twist': g(
    ["Lie on your back with the arms out wide in a T shape and the knees bent toward the chest.", "Drop both knees to one side, keeping the shoulders down on the floor.", "Turn your head the opposite way if comfortable, exhale, and hold before switching sides."],
    ["Keep the knees together or place a cushion under them to reduce the twist.", "Skip with acute lower-back pain or recent hip surgery."],
    ["Exhale as you turn.", "Shoulders stay down on the floor.", "Hold 5 breaths each side."],
  ),
  'yoga-child': g(
    ["Kneel with the big toes together and the knees wide apart.", "Sit the hips back toward the heels and walk the hands forward, resting the forehead down.", "Breathe into the back for 5–10 slow breaths."],
    ["Use a cushion between the hips and heels or under the forehead if it is uncomfortable.", "Skip with knee pain or come out if your legs go numb."],
    ["Breathe into the back.", "Hips back to the heels, forehead down.", "Hold 30–90 seconds."],
  ),
};

/** Guide for an exercise, with a minimal fallback built from its cue if one is ever missing. */
export function exerciseGuide(exercise: Pick<Exercise, "id" | "cue" | "keyPoint">): MoveGuide {
  return (
    EXERCISE_GUIDES[exercise.id] ?? {
      instructions: [exercise.cue],
      warnings: ["Stop at once if you feel sharp pain, dizziness or numbness, and check with a doctor before training with an injury."],
      rules: [...(exercise.keyPoint ? [exercise.keyPoint] : []), "Log only clean reps; form comes before weight."],
    }
  );
}
