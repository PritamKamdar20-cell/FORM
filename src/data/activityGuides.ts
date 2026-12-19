import type { ActivityPreset, MoveGuide } from "../types";

const g = (instructions: string[], warnings: string[], rules: string[]): MoveGuide => ({ instructions, warnings, rules });

/**
 * Instructions, warnings and rules for every activity in ACTIVITIES, keyed by
 * activity id. For games the rules are the real rules of that sport — players,
 * scoring, fouls, cards and how a match is won; for solo activities they are
 * the standards that make the session count.
 */
export const ACTIVITY_GUIDES: Record<string, MoveGuide> = {
  // ---------------- team and field games ----------------
  football: g(
    ["Warm up for 10 minutes with jogging, leg swings and short sprints before kick-off.", "Play your position, call for the ball and stay on your feet in challenges.", "Cool down with an easy jog and hamstring and calf stretches."],
    ["Wear shin guards and boots suited to the surface; do not play on with a suspected head injury.", "Stop and get help for chest pain, dizziness or a twisted knee that cannot take weight."],
    [
      "11 players a side (10 outfield and a keeper); a match is two halves of 45 minutes plus stoppage time.",
      "A goal counts when the whole ball crosses the goal line between the posts and under the bar. Most goals wins.",
      "Out of play: a throw-in from where the ball left the touchline, or a corner or goal kick when it left the goal line last.",
      "Offside is called when a player is nearer the opponents' goal line than both the ball and the second-last opponent, in the opponents' half, when the ball is played to them.",
      "A foul or handball gives a free kick, or a penalty inside the box. A yellow card is a caution; a red card, or two yellows, sends the player off.",
    ],
  ),
  'football-casual': g(
    ["Pick teams and agree on the pitch size and match length before you start.", "Warm up with a few minutes of passing and easy jogging.", "Play at a pace you can keep up for the whole game."],
    ["Even soft ground can twist an ankle — wear shoes with grip and check the surface for holes or glass.", "Come off if you feel a twinge in the hamstring or groin."],
    [
      "Same laws as football on a smaller pitch — 5, 7 or 11 a side depending on the space.",
      "A goal counts when the whole ball crosses the line; teams change ends at half-time.",
      "Throw-in when the ball goes out on the side, corner or goal kick when it goes out over the goal line.",
      "Most kickabouts play without offside; agree that, the match length and the pitch size before kick-off.",
      "A foul or handball gives a free kick, and a foul in the penalty area is a penalty.",
    ],
  ),
  basketball: g(
    ["Warm up with easy jogging, defensive slides and lay-up lines.", "On offence, move the ball quickly and cut to open space; on defence, stay low and slide your feet.", "Cool down with a walk and calf and hamstring stretches."],
    ["Tape or brace weak ankles and check the court for wet patches.", "Stop with ankle or knee pain — land with bent knees, not straight legs."],
    [
      "Five players a side; four quarters of 10 minutes (FIBA) or 12 minutes (NBA).",
      "A field goal is 2 points, 3 from beyond the arc, and a free throw is 1. Most points wins.",
      "A team must get a shot away within 24 seconds and cannot pass back into its own half.",
      "A player is out after 5 personal fouls (FIBA) or 6 (NBA); the other team shoots free throws once the team foul limit is reached.",
      "Three seconds in the key, travelling and double dribble are turnovers — the ball goes to the other team.",
    ],
  ),
  'basketball-shootaround': g(
    ["Start close to the basket with form shooting, then step back to free throws and jump shots.", "Follow every shot and go straight back up for the rebound.", "Finish with 10 free throws and count how many drop."],
    ["Do not shoot on a tired arm for too long; stop with shoulder or wrist pain.", "Check the hoop and backboard are safe before you play."],
    [
      "A free throw is 1 point, a basket inside the arc 2, and a shot from beyond the arc 3.",
      "Shoot free throws from behind the line; step over it before the ball touches the rim and the shot does not count.",
      "Both feet must be behind the arc when you jump for a shot to count 3.",
      "Game shots from game spots — count makes out of attempts from the same spots each week.",
    ],
  ),
  cricket: g(
    ["Warm up with light jogging, arm circles and catching drills.", "Bat with a steady stance and call clearly when running between the wickets.", "Fielders walk in with the bowler and back up throws every ball."],
    ["Wear a helmet against fast bowling, pads and gloves when keeping, and never play on with a blow to the head.", "Warm up shoulders before bowling; stop with elbow or shoulder pain."],
    [
      "Two teams of 11; limited-overs matches are 20 or 50 overs a side, with 10 wickets to lose.",
      "Runs come from running between the wickets (one per completed length) and boundaries: four along the ground, six over the rope.",
      "A batter is out bowled, caught, lbw, run out or stumped. A no-ball gives a run and a free hit; a wide also costs a run.",
      "An over is six legal balls; an innings ends when 10 wickets fall or the overs run out. Most runs wins.",
    ],
  ),
  'cricket-nets': g(
    ["Warm up the shoulders and jog before you pick up a bat or ball.", "Bat in sets: pick one shot to groove and play each ball on its merits.", "Bowlers bowl in short spells and walk through the action every ball."],
    ["Never walk into a net while someone is batting; wait for the bowler to finish.", "Use a bowling marker or cones so bowlers do not step on a ball."],
    ["One batter per net, one ball in play at a time.", "Bowlers bowl in spells of no more than four to six overs.", "Stretch the forearm and shoulder afterwards."],
  ),
  hockey: g(
    ["Warm up with jogging, stick-handling and short passing before the push-back.", "Keep the stick below hip height and play with the flat side of the stick only.", "Cool down with gentle jogging and hamstring stretches."],
    ["Wear a mouth guard and shin guards; never raise the stick above waist height.", "Stop and seek help for a blow to the head, face or knee."],
    [
      "Two teams of 11 including a goalkeeper; four quarters of 15 minutes.",
      "A goal counts only from a shot inside the shooting circle (the D). Most goals wins.",
      "The ball may be played with the flat side of the stick only; the rounded back is a foul.",
      "No body contact: obstruction, charging or a raised stick gives a free hit, or a penalty corner or stroke inside the D.",
      "A green card is a 2-minute suspension, a yellow card 5 or 10 minutes, and a red card ends the player's match.",
    ],
  ),
  rugby: g(
    ["Warm up thoroughly for at least 15 minutes, including tackling technique at walking pace.", "In contact, tackle below the ball carrier's shoulders and wrap the arms.", "Cool down with easy jogging and stretches for the calves and hips."],
    ["Never play contact rugby without a qualified coach and proper mouth guard and boots.", "Any suspected concussion means leaving the pitch for the day and seeing a doctor."],
    [
      "Two teams of 15 in union, or 7 in sevens; a try is 5 points, a conversion 2, a penalty goal 3 and a drop goal 3.",
      "The ball must be passed backwards or knocked back. A forward pass or knock-on gives a scrum to the other team.",
      "A tackler must wrap both arms below the shoulders; a high tackle, tip tackle or shoulder charge is a penalty and usually a card.",
      "At a ruck or maul, players must stay on their feet, come through the gate and not use their hands in the ruck.",
      "Offside: players in front of the ball at a ruck, maul or lineout must stay behind their offside line until the ball is played. Only the captain speaks to the referee.",
    ],
  ),
  baseball: g(
    ["Warm up the shoulders with throwing drills, starting short and moving back.", "Bat with a level swing and run through first base.", "Fielders back up every throw to a base."],
    ["Wear a helmet when batting and never throw a ball at someone's head or back.", "Warm up the arm fully before throwing hard; stop with elbow or shoulder pain."],
    [
      "Nine players a side, nine innings each (seven in many softball games), three outs per half-inning and then the teams swap.",
      "A run scores when a runner crosses home plate. Hits are a single, double, triple or a home run (all four bases).",
      "Three strikes is an out; four balls is a walk to first base. A foul ball is a strike unless it is the third.",
      "A runner is out when forced at a base, tagged off a base, caught on the fly or struck out.",
      "A dropped third strike can be run on only when first base is open.",
    ],
  ),
  ultimate: g(
    ["Warm up with jogging, cutting and short throws.", "On offence, create space and throw to a teammate; on defence, mark the thrower.", "Sub on and off at every point so everyone stays fresh."],
    ["Non-contact sport: the marker may not touch the thrower.", "Stop with hamstring or ankle pain; warm up the legs well before sprinting."],
    [
      "Two teams of seven on the standard field; games are often first to 15 or 17 points, or a time cap.",
      "The disc is advanced only by passing — you may not run or walk with it.",
      "Possession switches when a pass is dropped, intercepted or goes out of bounds; the defender takes over the stall count.",
      "The thrower has 10 seconds to release (the stall count) and the marker must stand a disc's length away to start.",
      "Non-contact sport: picks and contact are fouls called by the players themselves; after a goal the teams swap ends and the scoring team pulls.",
    ],
  ),
  volleyball: g(
    ["Warm up with jogging, shoulder circles and easy setting in pairs.", "Call the ball loudly, move your feet, and pass with a platform or set overhead.", "Rotate clockwise after winning back serve."],
    ["Keep the court floor dry and clear; never play with wet hands near the net.", "Stop with finger, shoulder or ankle pain."],
    [
      "Six players a side on court; sets are to 25 points (win by two) and the match is best of five, with the decider to 15.",
      "A side may touch the ball three times and no player twice in a row; the ball landing on the line is in.",
      "No touching the net or crossing the centre line; the server may not step on or over the end line when serving.",
      "A block does not count as one of the three touches, so a team that blocks still has all three hits left.",
      "Teams rotate clockwise when they win back the serve, and a set continues until a team leads by two.",
    ],
  ),
  'beach-volleyball': g(
    ["Warm up on the sand with easy jogging and barefoot passing.", "Play two-a-side, calling every ball and moving your feet to get behind it.", "Keep the sets in the sand low and under control."],
    ["Sand hides glass and hard objects — scan the court first and warm up the ankles.", "Wear sunscreen and a hat; drink water often in the heat."],
    [
      "Two players a side on sand; the first two sets are to 21 points (win by two), the decider to 15.",
      "Two touches per side; if the first touch is a block, the team still has three touches.",
      "No open-hand setting on the first contact; a hand-set first is a fault.",
      "The server may stand anywhere behind the end line and may jump-serve; the ball touching the line is in.",
      "Teams switch ends every 7 points in the first two sets and every 5 in the deciding set.",
    ],
  ),

  // ---------------- racket sports ----------------
  badminton: g(
    ["Warm up with jogging, wrist circles and easy clears across the net.", "Serve diagonally, then move back to the middle of your court after every shot.", "Play to 21 points and switch ends after the first game."],
    ["Drink water between games and check the floor is dry behind you.", "Stop with shoulder, elbow or Achilles pain; ease off on overhead smashes."],
    [
      "Singles is one player a side; a match is best of three games to 21 points, win by two.",
      "At 20–20 play continues until a side leads by two; at 29–29 the next point wins the game.",
      "Serve diagonally into the opposite service box, hitting the shuttle below waist height; a serve touching the net and landing in is a let.",
      "A point and the serve are won on every rally; the server serves from the right court on an even score and the left on an odd score.",
      "A shuttle landing on the line is in; hit it out or into the net and the point goes to your opponent.",
    ],
  ),
  'badminton-social': g(
    ["Agree whether you are playing doubles or rotating partners.", "Change sides or partners every few points so everyone plays together.", "Keep games short and friendly — first to 15 or 21."],
    ["Clear the court behind you before stepping back for a lob.", "Keep water nearby and rest between games in warm halls."],
    [
      "Same laws as badminton: games to 21 points, win by two, best of three.",
      "Serve diagonally into the opposite service box; the server stands on the right on an even score and the left on an odd score.",
      "In doubles only the server's partner returns the serve, and each team has one serve per turn.",
      "A shuttle on the line is in; change ends at the end of each game and at 11 points in the deciding game.",
      "Agree before the first serve whether you are playing doubles, mixed or rotating partners.",
    ],
  ),
  tennis: g(
    ["Warm up with easy rallies from the service line and shoulder and hip looseners.", "Serve from behind the baseline, starting each point with two serves.", "Recover to the middle between shots and call the score before each point."],
    ["Wear court shoes and keep the court clear of stray balls.", "Stop with elbow or shoulder pain; ease off on serves."],
    [
      "One player a side; points go 15, 30, 40, game. A set is first to six games with a two-game lead; a tie-break (first to 7) settles 6–6.",
      "Matches are usually best of three sets; you win a point when the opponent cannot return before a second bounce, hits into the net or hits out.",
      "Serve diagonally into the service box with two attempts per point; a serve clipping the net and landing in is a let and is replayed.",
      "The ball on the line is in; change ends after every odd game, and the player who received first in a tie-break serves first in the next set.",
      "The server must stay behind the baseline between the centre mark and the sideline until the serve is struck, or it is a foot fault.",
    ],
  ),
  'tennis-doubles': g(
    ["Warm up with easy rallies and agree who serves first and from which side.", "One player serves and stays back; the partner poaches at the net when the return is high.", "Change ends after every odd game."],
    ["Call every ball loudly and do not cross your partner's path without a call.", "Keep the court free of balls between points."],
    [
      "Two players a side; the serving team decides which partner serves each game.",
      "Service alternates between the two teams every game, and the partners alternate as server.",
      "The receiver is the player on the side the serve is directed to; the receiving pair may change who returns between points.",
      "Serve diagonally into the service box with two attempts per point; the ball on the line is in.",
      "Sets are first to six games with a two-game lead; at 6–6 a tie-break (first to 7) decides the set.",
    ],
  ),
  'table-tennis': g(
    ["Warm up with gentle rallies and get your stance low with the knees bent.", "Serve from the palm of the free hand, then return to the ready position.", "Play to 11 points and swap ends after every game."],
    ["Watch the table corners and the floor for stray balls.", "Stand on a dry, clear floor and stop with wrist or shoulder pain."],
    [
      "Games are to 11 points, win by two; a match is best of five or seven games.",
      "Serve from an open palm so the ball bounces once on your side, over the net and on your opponent's side; the serve changes every two points.",
      "At 10–10 the serve changes every point and the game goes on until a player leads by two.",
      "A ball touching the edge of the table counts as in; a serve that clips the net and lands in is a let and is replayed.",
      "Swap ends after every game and at 5 points in the deciding game.",
    ],
  ),
  squash: g(
    ["Warm up for 5–10 minutes with easy rallying and cuff the ball short.", "Play your opponent off the back wall, then move straight back to the T.", "Play points to 11 and rest fully between games."],
    ["Wear eye protection and call every shot loudly, especially when you are in front of your opponent.", "Never swing for the ball if your opponent is within reach of your racket."],
    [
      "A match is best of five games to 11 points under point-a-rally scoring: the winner of each rally scores.",
      "At 10–10 the game goes on until a player leads by two.",
      "The ball may hit any wall above the tin, then must be played before its second bounce; hitting the tin or the floor first is out.",
      "You also lose the rally if the ball bounces twice or you fail to return a legal shot.",
      "Obstruction or contact gives a let or a stroke (point) to your opponent; the referee decides, or the players call it in a friendly game.",
    ],
  ),
  pickleball: g(
    ["Warm up with easy dinks at the kitchen line and shoulder circles.", "Serve underhand diagonally, then move up after your return.", "Play to 11 points, win by two."],
    ["Stay out of the kitchen (non-volley zone) when hitting a volley, and keep the court dry.", "Stop with knee or shoulder pain; warm up the legs first."],
    [
      "Games are to 11 points, win by two; in traditional scoring only the serving side can score.",
      "Serve underhand diagonally into the opposite service box from behind the baseline; both partners serve in turn before the serve passes to the other team.",
      "The first two shots of each point (serve and return) must bounce before anyone may volley.",
      "The kitchen: you may not volley while touching the non-volley zone line or the zone itself, and you may step in only after the ball has bounced there.",
      "A serve that touches the net and lands in the correct box is a let and is replayed; one that clips the net and lands out is a fault.",
    ],
  ),

  // ---------------- out and about ----------------
  walk: g(
    ["Start easy for two minutes with a natural stride.", "Pick up to a brisk pace, arms swinging and posture tall.", "Finish with two easy minutes to cool down."],
    ["Choose lit, pavements-first routes and be visible in low light.", "Stop with chest pain, dizziness or unusual breathlessness and seek help."],
    ["30–45 minutes at a brisk pace.", "Phone in pocket, arms swinging.", "Aim for the same time most days."],
  ),
  'dog-walk': g(
    ["Fit a collar or harness that fits snugly and take water for the dog.", "Let the dog set a sniffing pace for part of the walk, then walk briskly for the rest.", "Finish with water and a quick check of paws."],
    ["Keep the dog on a lead near roads and other dogs.", "Take caution in hot weather — walk early or late and check the pavement is not too hot for paws."],
    ["Bring water and a lead.", "Scoop and bin every mess.", "15–45 minutes depending on the dog's size and age."],
  ),
  'run-easy': g(
    ["Warm up with five minutes of brisk walking and leg swings.", "Jog at a conversational pace where you can speak in full sentences.", "Finish with five minutes of walking and hamstring and calf stretches."],
    ["Stop and walk if you feel pain in the knees, shins or Achilles.", "Choose a well-lit route and wear visible clothing in low light."],
    ["Conversational pace the whole way.", "20–40 minutes, three to four times a week.", "Do not add more than 10 percent to your weekly time each week."],
  ),
  'run-steady': g(
    ["Warm up for five to ten minutes of easy jogging.", "Hold a steady, controlled effort — slightly harder than easy but repeatable.", "Cool down with five minutes of easy jogging and stretches."],
    ["Keep to a pace you could hold for a race; stop with chest pain or dizziness.", "Do not do steady runs back-to-back days when starting out."],
    ["Steady effort: breathing hard but controlled.", "20–35 minutes.", "One or two steady runs a week is plenty."],
  ),
  'run-intervals': g(
    ["Warm up for ten minutes of easy jogging and drills.", "Run 30–60 seconds at a hard but controlled pace, then walk or jog for the same time.", "Repeat for the planned rounds and finish with easy jogging."],
    ["Never do intervals cold, and stop at once with leg or chest pain.", "Run on a track, grass or a quiet path — not in traffic."],
    ["Hard effort must stay repeatable across all rounds.", "Easy recovery at least as long as the hard effort.", "Once a week is enough for most runners."],
  ),
  'trail-run': g(
    ["Check the route and weather, carry water and tell someone where you are going.", "Warm up with easy jogging on flat ground, then run the trail at a relaxed pace.", "Take the downhills short and quick and walk the steep climbs."],
    ["Trails hide roots and rocks — look ahead and do not run with headphones in both ears.", "Turn back with ankle or knee pain; signal may be patchy, so stay found."],
    ["Tell someone your route and expected return time.", "Carry water and a phone or whistle.", "Walk the steep climbs and run only what you can see is clear."],
  ),
  hike: g(
    ["Check the weather, wear boots with grip and pack water, snacks and a rain layer.", "Set a steady pace and take short breaks to drink before you feel thirsty.", "Save energy for the descent and take the downhills slowly."],
    ["Stay on marked paths and tell someone your route before you set off.", "Turn back if the weather turns, light fades or a member of the group is struggling."],
    ["Water and a charged phone in every pack.", "Leave no trace — take everything home.", "Stay together; the pace of the slowest walker sets the pace."],
  ),
  trek: g(
    ["Pack light: water, food, layers, first-aid kit and a map or offline route.", "Walk at a steady rhythm with short steps on climbs and use poles for long descents.", "Reach camp with daylight to spare and pitch before dark."],
    ["Trek with a partner or group and never leave the marked route.", "Do not trek with chest pain, altitude sickness or a fever — descend if symptoms worsen."],
    ["Pack out all rubbish.", "Tell a contact your route and return date.", "Water, layers and a light in every pack."],
  ),
  stairs: g(
    ["Warm up with two minutes of walking on the flat.", "Climb at a steady pace, using the handrail only for balance and pushing through the whole foot.", "Walk down or take the lift to spare the knees."],
    ["Hold the handrail if you feel unsteady and take the lift with knee or heart problems.", "Climbing in a public stairwell? Keep the route clear and well lit."],
    ["Use the handrail for balance only.", "Walk down to spare the knees.", "5–15 minutes of climbing with rest between bouts."],
  ),
  'golf-walk': g(
    ["Warm up with arm circles, side bends and easy practice swings.", "Walk the course at a steady pace, carrying or pushing light, and keep up with the group ahead.", "Stretch your shoulders and back after the round."],
    ["Apply sunscreen and a hat, and drink water every few holes.", "Pause your swing with lightning in the area; stop with back or elbow pain."],
    [
      "Play the ball as it lies; the lowest total of strokes over 9 or 18 holes wins.",
      "A hole is finished when the ball is holed out; your score for it is the total strokes including penalties.",
      "Out of bounds or a lost ball costs a stroke and distance: replay from where you last played, adding one penalty stroke.",
      "A ball in a penalty area (water, red or yellow stakes) costs one penalty stroke: play it as it lies or take relief under the red or yellow rule.",
      "Let faster groups play through, do not swing when anyone is within earshot, and repair pitch marks and rake bunkers.",
    ],
  ),
  gardening: g(
    ["Warm up with a short walk and a few toe touches before you bend.", "Lift with your legs, kneel on a pad for ground work and switch sides often.", "Stretch your back and legs afterwards."],
    ["Wear gloves and eye protection when cutting or using chemicals; keep tools pointed down.", "Stop and rest with lower-back pain, and never lift more than you can comfortably carry."],
    ["Kneel or squat rather than stooping for long periods.", "Keep tools off the path so nobody trips.", "Take a water break every 30 minutes."],
  ),
  playground: g(
    ["Let the children warm up by running around before the climbing starts.", "Stay within arm's reach on climbing frames and check the equipment is dry.", "Finish with a walk home and a drink."],
    ["Check that the play equipment is safe and that the child is dressed for it.", "Stop if you feel back strain from lifting children repeatedly."],
    ["A hand on the child when they climb high.", "Children off the big equipment while you lift the little ones.", "Water and a snack within reach."],
  ),

  // ---------------- water ----------------
  swim: g(
    ["Warm up with two easy lengths and get your face in and exhale under the water.", "Swim laps at an easy pace, rotating from the hips and reaching long on each stroke.", "Cool down with two easy lengths."],
    ["Never swim alone without a lifeguard; always know the depth.", "Come out and rest if you feel breathless, cold or dizzy."],
    ["Easy pace with a long exhale under water.", "Stay in your lane and look before you push off.", "Swim within your depth."],
  ),
  'open-water': g(
    ["Check the water temperature, currents and forecast before you get in.", "Wear a brightly coloured cap and goggles, acclimatise to the water, and swim in a group.", "Sight on a fixed landmark every few strokes and stay inside the marked area."],
    ["Never swim open water alone, and never dive into water you have not checked.", "Get out immediately if you feel cold, disoriented or short of breath; cold water can weaken you fast."],
    ["Swim with a buddy and a float or buoy line where available.", "Stay inside the marked swimming area.", "Sight the landmark every few strokes."],
  ),
  kayak: g(
    ["Check the weather and wear a buoyancy aid before you launch.", "Hold the paddle with both hands, rotate from the torso and pull the paddle past your hip.", "Stay near the shore and keep the boat pointing into waves."],
    ["Always wear a buoyancy aid and never paddle alone on open water.", "Turn back if the wind picks up or the weather turns."],
    ["Buoyancy aid on before you launch.", "Tell someone your route and return time.", "Stay within your skill level and near the shore."],
  ),
  surf: g(
    ["Check the forecast, tide and surf report, and watch the waves for five minutes before paddling out.", "Warm up on the beach and never dive off the board — keep the nose up.", "In the water, paddle outside the impact zone and respect the queue."],
    ["Never surf alone as a beginner; use a qualified school and a foam board.", "Stay out of the water with a suspected head or neck injury."],
    ["One person per wave; the person closest to the peak has right of way.", "Do not let go of the board in front of others.", "Stay between the flags on a patrolled beach."],
  ),
  paddleboard: g(
    ["Choose calm water first and check the wind and tide.", "Stand in the middle of the board, feet hip-width, knees soft, holding the paddle like a broom.", "Paddle with straight arms and rotate from the torso."],
    ["Wear a buoyancy aid or ankle leash as required on the water; stay on calm, supervised water as a beginner.", "Kneel if the water gets choppy."],
    ["Leash or buoyancy aid on before you launch.", "Stay close to shore in calm water.", "Tell someone where you are going."],
  ),

  // ---------------- wheels ----------------
  'cycle-leisure': g(
    ["Check brakes, tyres and chain, then set the saddle so the knee is slightly bent at the bottom of the pedal stroke.", "Ride at an easy, steady cadence on a quiet route, looking ahead and signalling every turn.", "Spin easily for the last few minutes and stretch the legs."],
    ["Wear a helmet that fits and bright clothing; use lights in low light.", "Stop with knee or neck pain; raise the saddle or shorten the ride."],
    ["Helmet on before you move off.", "Signal every turn and obey traffic lights.", "Easy pace — you can still chat."],
  ),
  'cycle-commute': g(
    ["Plan the route in advance, favouring cycle lanes and quieter streets.", "Divide the ride into an easy start, steady middle and easy finish.", "Wash hands and stretch after arriving."],
    ["Use lights front and white, rear and red, at night; wear a helmet and high-visibility layers.", "Stop and walk across busy junctions if you feel unsafe."],
    ["Lights on at night, helmet on every ride.", "Ride predictably — no weaving between parked cars.", "Cycle in the door zone's opposite: a door's width from parked cars."],
  ),
  'cycle-hard': g(
    ["Warm up for ten minutes easy before pushing the pace.", "Ride hard, smooth and repeatable on a quiet road, hill or turbo trainer, keeping a cadence you can sustain.", "Spin easy for ten minutes to cool down."],
    ["Wear a helmet and check the route is clear before you sprint or climb standing.", "Stop with chest pain, dizziness or knee pain; never chase speed on wet descents."],
    ["Hard effort on a quiet road or trainer, not in traffic.", "Smooth, repeatable effort; no sprinting with your eyes down.", "Allow time to warm up and cool down."],
  ),
  mtb: g(
    ["Check the brakes, tyres and suspension, then warm up with a short easy ride.", "On descents move your weight back, look ahead, and brake before corners with both brakes.", "Walk any feature you have not ridden before."],
    ["Wear a helmet and gloves; never ride beyond the trail rating for your skill.", "Ride with someone who knows the trail and carry a phone in a wet bag."],
    ["Walk anything you are not sure about.", "Stay on the trail — do not skid or cut corners.", "Bikes give way to walkers and horses."],
  ),
  skateboard: g(
    ["Check the deck, trucks and wheels, and pick a smooth, dry surface clear of traffic.", "Warm up with easy pushes and tick-tacking.", "Wear pads for anything new and stop before you get tired."],
    ["Always wear a helmet and pads; a third of skate injuries are wrist fractures.", "Do not skate in traffic or on wet ground."],
    ["Helmet on every session.", "Ride only where skating is allowed.", "Give pedestrians the right of way and do not try a new move on a public pavement."],
  ),
  rollerblade: g(
    ["Check the boots are buckled tight and the wheels turn freely.", "Learn the heel brake on a flat, traffic-free surface before going out.", "Wear pads and keep the knees slightly bent."],
    ["Always wear a helmet, wrist guards, elbow and knee pads.", "Use smooth, dry surfaces clear of traffic."],
    ["Helmet and pads on every session.", "Use the heel brake — do not try to stop with your toes.", "Stay on the right and give walkers room."],
  ),

  // ---------------- winter ----------------
  ski: g(
    ["Warm up on an easy run and follow lessons if this is your first season.", "Keep elbows forward and ski with the skis parallel, turning from the edges.", "Stop to the side of the run and check behind before you set off."],
    ["Wear a helmet and a properly adjusted binding; never ski off-piste without a guide.", "Never ski on closed runs or when tired — most injuries happen late in the day."],
    ["Do not stop under a crest or in the middle of the run.", "Stay in control and follow the skier's code of conduct.", "The person in front has right of way."],
  ),
  snowboard: g(
    ["Check the bindings and leash, warm up on a gentle slope and follow lessons first.", "Keep your weight over the front foot and steer by shifting your weight onto the edge.", "Sit to the side of the slope to rest or strap in."],
    ["Always wear a helmet and wrist guards; learn to fall with closed fists.", "Check the base of the slope is clear before you ride down."],
    ["Before starting downhill, check the run is clear.", "Rest at the side, never in the middle of the slope.", "Follow the skier's code of conduct."],
  ),
  'ice-skate': g(
    ["Check the boots are tied snugly and skate on a rink you know.", "Take short, V-shaped pushes with the knees bent and arms out for balance.", "Learn to fall forward on the knee pads and get up quickly."],
    ["Wear a helmet and knee pads as a beginner and always on public ice.", "Never skate on natural ice unless it is officially declared safe."],
    ["Skate in the same direction as everyone else.", "No stopping on the boards or walking across the flow.", "Beginners stay near the boards."],
  ),

  // ---------------- studio and fitness ----------------
  climb: g(
    ["Warm up the fingers and shoulders with easy climbing and ten minutes of easy moves.", "Climb with your feet first, straight arms and hips close to the wall.", "Lower off or climb down instead of jumping, and stretch the forearms afterwards."],
    ["Never climb without a partner checked on belay and a properly tied knot.", "Come down once your grip is failing — most finger injuries happen through the best climbers' grip give out."],
    ["Double-check each other's knot and belay device before every climb.", "Two people on a rope minimum — never climb alone.", "Call 'rope' before dropping anything."],
  ),
  boulder: g(
    ["Warm up on easy problems and circulate through the hall before trying hard ones.", "Plan the route from the ground, climb with your feet and hips close to the wall.", "Down-climb or jump off with soft knees onto mats."],
    ["Only jump down onto thick mats; never land on your feet from height with straight legs.", "Come off the wall when your grip is gone; rest between attempts."],
    ["One person on a problem at a time.", "Do not walk under someone who is climbing.", "Chalk and brushes back on the shelf after use."],
  ),
  dance: g(
    ["Warm up with easy stepping to the beat and joint circles.", "Follow the counts, keep the knees soft and learn the steps slowly before adding speed.", "Cool down with easy swaying and calf and hip stretches."],
    ["Wear shoes that support turning and clear the floor of clutter.", "Stop with knee or ankle pain; skip spins until you feel steady."],
    ["Warm up for at least five minutes.", "Learn steps slowly first, speed comes later.", "Clear a space of about two metres around you."],
  ),
  aerobics: g(
    ["Warm up with marching and easy steps for five minutes.", "Follow the class at your own intensity; keep the core braced and the knees soft on every landing.", "Cool down with walking and stretching."],
    ["Land softly with bent knees and keep the step platform dry.", "Stop with chest pain, dizziness or joint pain."],
    ["Warm up and cool down every class.", "Land soft with bent knees.", "Work at a pace where you can still say a few words."],
  ),
  'jump-rope': g(
    ["Pick a rope that reaches your armpits when you stand on the middle of it.", "Turn the rope with the wrists and make small hops with soft knees.", "Rest 30–60 seconds between sets."],
    ["Use a cushioned surface and skip with calf, shin or ankle pain.", "Stop at once with sharp calf or Achilles pain."],
    ["Small hops, soft knees.", "Wrists do the turning.", "30–90 second sets with rest."],
  ),
  boxing: g(
    ["Wrap the hands, warm up with skipping and shadow boxing, then hit the bag at about 70 percent for the first round.", "Throw straight punches from the hips with the chin tucked and the hands returning to the guard.", "Finish with shadow boxing and shoulder and wrist stretches."],
    ["Wrap the hands properly for every session and never punch a hard bag without gloves or wraps.", "Stop with wrist, elbow or shoulder pain."],
    ["Keep the thumb on the outside of the fist.", "Hands return to the guard after every punch.", "Hit at a pace you can hold for the whole round."],
  ),
  'martial-arts': g(
    ["Bow in, warm up thoroughly and learn the technique at slow speed before sparring.", "Practice with a partner at first, then add speed and resistance under supervision.", "Stretch down and hydrate after class."],
    ["Sparring is light to the head only, or not at all — and never without a qualified instructor and proper protective gear.", "Stop with any suspected concussion, joint injury or dizziness."],
    ["Show respect to instructors and partners; bow when entering the mat.", "No shoes on the mat.", "Spar with control; heavy contact ends the round."],
  ),
  yoga: g(
    ["Come onto the mat and sit quietly for a few slow breaths before you begin.", "Move through the poses slowly, linking the breath to each movement and never forcing a stretch.", "Rest in child's pose whenever you need to and finish with a few minutes lying still."],
    ["Skip or use a wall and props with neck, shoulder or back injuries, pregnancy or low blood pressure.", "Back off the moment you feel sharp pain, numbness or dizziness."],
    ["Breathe through the nose, steady and even.", "Never push into pain — move only as far as comfortable.", "Rest whenever you need and rejoin when ready."],
  ),
  pilates: g(
    ["Start lying on the mat and find neutral spine with the ribs down and the navel drawn in.", "Move slowly with control, exhaling on the effort and keeping the core switched on.", "Finish with a few minutes of resting and stretching."],
    ["Skip or modify moves with osteoporosis, neck or lower-back injuries, or pregnancy.", "Stop with sharp pain or if the back arches when it should stay flat."],
    ["Control beats repetition — no momentum.", "Breathe out on the effort.", "Keep the ribs down and the core drawn in."],
  ),
};

/** Guide for an activity or game, with a minimal fallback built from its tip if one is ever missing. */
export function activityGuide(activity: Pick<ActivityPreset, "id" | "name" | "tip">): MoveGuide {
  return (
    ACTIVITY_GUIDES[activity.id] ?? {
      instructions: ["Warm up for five to ten minutes with easy movement before you start.", ...(activity.tip ? [activity.tip] : [`Play ${activity.name} at a pace you can sustain.`]), "Cool down with easy walking and stretches."],
      warnings: ["Stop at once if you feel chest pain, dizziness or sharp joint pain, and check with a doctor before exercising with a medical condition."],
      rules: ["Warm up before and cool down after.", "Drink water before, during and after."],
    }
  );
}
