/**
 * Real form photographs for every move that has one — nothing here is drawn
 * by hand. Built from two openly licensed sources collected from the internet:
 *
 * 1. free-exercise-db (https://github.com/yuhonas/free-exercise-db), released
 *    into the public domain (Unlicense). Each entry has two photos, the start
 *    and end of the rep, so the demo can flip between them like a two-frame
 *    clip. Served from jsDelivr pinned to one commit so the images never
 *    change under us.
 * 2. Wikimedia Commons, for yoga poses and moves the first library does not
 *    cover, under CC BY / CC BY-SA licences. Each photo carries its author and
 *    licence in the credit line shown under the demo.
 * 3. Flickr photos under CC BY 2.0 (found through Openverse) for the last few
 *    moves neither library pictures.
 *
 * Every exercise in the library resolves to a real photo. Update the mapping
 * here by hand if an exercise is added (checked by scripts/verify.ts).
 */

export const FREE_EXERCISE_DB_SHA = "1970b4a8326c2e2f65d289aca7f9b7420fddf48e";
export const FREE_EXERCISE_DB_BASE = `https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@${FREE_EXERCISE_DB_SHA}/exercises`;
export const FREE_EXERCISE_DB_HREF = "https://github.com/yuhonas/free-exercise-db";

/** exerciseId -> [name in free-exercise-db, folder in the exercises directory]. */
export const DB_PHOTOS: Record<string, [name: string, folder: string]> = {
  "squat": ["Barbell Squat", "Barbell_Squat"],
  "goblet": ["Goblet Squat", "Goblet_Squat"],
  "front-squat": ["Front Barbell Squat", "Front_Barbell_Squat"],
  "hack-squat": ["Hack Squat", "Hack_Squat"],
  "leg-press": ["Leg Press", "Leg_Press"],
  "pistol-squat": ["Kettlebell Pistol Squat", "Kettlebell_Pistol_Squat"],
  "rdl": ["Romanian Deadlift", "Romanian_Deadlift"],
  "deadlift": ["Barbell Deadlift", "Barbell_Deadlift"],
  "sumo-deadlift": ["Sumo Deadlift", "Sumo_Deadlift"],
  "good-morning": ["Good Morning", "Good_Morning"],
  "hip-thrust": ["Barbell Hip Thrust", "Barbell_Hip_Thrust"],
  "glute-bridge": ["Butt Lift (Bridge)", "Butt_Lift_Bridge"],
  "leg-curl": ["Lying Leg Curls", "Lying_Leg_Curls"],
  "leg-extension": ["Leg Extensions", "Leg_Extensions"],
  "nordic": ["Glute Ham Raise", "Glute_Ham_Raise"],
  "lunge": ["Bodyweight Walking Lunge", "Bodyweight_Walking_Lunge"],
  "bulgarian": ["Split Squat with Dumbbells", "Split_Squat_with_Dumbbells"],
  "step-up": ["Dumbbell Step Ups", "Dumbbell_Step_Ups"],
  "calf": ["Standing Calf Raises", "Standing_Calf_Raises"],
  "seated-calf": ["Seated Calf Raise", "Seated_Calf_Raise"],
  "bench": ["Barbell Bench Press - Medium Grip", "Barbell_Bench_Press_-_Medium_Grip"],
  "incline-bench": ["Barbell Incline Bench Press - Medium Grip", "Barbell_Incline_Bench_Press_-_Medium_Grip"],
  "db-press": ["Incline Dumbbell Press", "Incline_Dumbbell_Press"],
  "machine-chest-press": ["Machine Bench Press", "Machine_Bench_Press"],
  "pushup": ["Pushups", "Pushups"],
  "decline-pushup": ["Push-Ups With Feet Elevated", "Push-Ups_With_Feet_Elevated"],
  "diamond-pushup": ["Push-Ups - Close Triceps Position", "Push-Ups_-_Close_Triceps_Position"],
  "pike-pushup": ["Handstand Push-Ups", "Handstand_Push-Ups"],
  "cable-fly": ["Cable Crossover", "Cable_Crossover"],
  "pec-deck": ["Butterfly", "Butterfly"],
  "ohp": ["Barbell Shoulder Press", "Barbell_Shoulder_Press"],
  "db-shoulder-press": ["Dumbbell Shoulder Press", "Dumbbell_Shoulder_Press"],
  "arnold-press": ["Arnold Dumbbell Press", "Arnold_Dumbbell_Press"],
  "handstand-pushup-wall": ["Handstand Push-Ups", "Handstand_Push-Ups"],
  "dip": ["Dips - Triceps Version", "Dips_-_Triceps_Version"],
  "close-grip-bench": ["Close-Grip Barbell Bench Press", "Close-Grip_Barbell_Bench_Press"],
  "skull-crusher": ["EZ-Bar Skullcrusher", "EZ-Bar_Skullcrusher"],
  "overhead-triceps": ["Seated Triceps Press", "Seated_Triceps_Press"],
  "lateral": ["Side Lateral Raise", "Side_Lateral_Raise"],
  "rear-delt-fly": ["Reverse Flyes", "Reverse_Flyes"],
  "pullup": ["Pullups", "Pullups"],
  "chin-up": ["Chin-Up", "Chin-Up"],
  "lat-pulldown": ["Wide-Grip Lat Pulldown", "Wide-Grip_Lat_Pulldown"],
  "straight-arm-pulldown": ["Straight-Arm Pulldown", "Straight-Arm_Pulldown"],
  "row": ["Bent Over Barbell Row", "Bent_Over_Barbell_Row"],
  "db-row": ["One-Arm Dumbbell Row", "One-Arm_Dumbbell_Row"],
  "t-bar-row": ["Lying T-Bar Row", "Lying_T-Bar_Row"],
  "seated-cable-row": ["Seated Cable Rows", "Seated_Cable_Rows"],
  "inverted-row": ["Inverted Row", "Inverted_Row"],
  "face-pull": ["Face Pull", "Face_Pull"],
  "shrug": ["Barbell Shrug", "Barbell_Shrug"],
  "curl": ["Dumbbell Bicep Curl", "Dumbbell_Bicep_Curl"],
  "hammer-curl": ["Alternate Hammer Curl", "Alternate_Hammer_Curl"],
  "preacher-curl": ["Preacher Curl", "Preacher_Curl"],
  "cable-curl": ["Standing Biceps Cable Curl", "Standing_Biceps_Cable_Curl"],
  "band-pull-apart": ["Band Pull Apart", "Band_Pull_Apart"],
  "plank": ["Plank", "Plank"],
  "side-plank": ["Side Bridge", "Side_Bridge"],
  "deadbug": ["Dead Bug", "Dead_Bug"],
  "leg-raise": ["Hanging Leg Raise", "Hanging_Leg_Raise"],
  "cable-crunch": ["Cable Crunch", "Cable_Crunch"],
  "ab-wheel": ["Ab Roller", "Ab_Roller"],
  "bicycle-crunch": ["Air Bike", "Air_Bike"],
  "russian-twist": ["Russian Twist", "Russian_Twist"],
  "pallof": ["Pallof Press", "Pallof_Press"],
  "mountain-climber": ["Mountain Climbers", "Mountain_Climbers"],
  "farmers-carry": ["Farmer's Walk", "Farmers_Walk"],
  "treadmill": ["Running, Treadmill", "Running_Treadmill"],
  "incline-walk": ["Walking, Treadmill", "Walking_Treadmill"],
  "bike": ["Bicycling, Stationary", "Bicycling_Stationary"],
  "rower": ["Rowing, Stationary", "Rowing_Stationary"],
  "jump-rope": ["Rope Jumping", "Rope_Jumping"],
  "stair-climb": ["Stairmaster", "Stairmaster"],
  "elliptical": ["Elliptical Trainer", "Elliptical_Trainer"],
  "box-jump": ["Front Box Jump", "Front_Box_Jump"],
  "kettlebell-swing": ["One-Arm Kettlebell Swings", "One-Arm_Kettlebell_Swings"],
  "battle-ropes": ["Battling Ropes", "Battling_Ropes"],
  "hip-flow": ["Standing Hip Circles", "Standing_Hip_Circles"],
  "hamstring": ["Hamstring Stretch", "Hamstring_Stretch"],
  "cat-cow": ["Cat Stretch", "Cat_Stretch"],
  "world-greatest": ["World's Greatest Stretch", "Worlds_Greatest_Stretch"],
  "couch-stretch": ["Kneeling Hip Flexor", "Kneeling_Hip_Flexor"],
  "calf-stretch": ["Calf Stretch Hands Against Wall", "Calf_Stretch_Hands_Against_Wall"],
  "ankle-mobility": ["Ankle Circles", "Ankle_Circles"],
  "yoga-low-lunge": ["Kneeling Hip Flexor", "Kneeling_Hip_Flexor"],
  "yoga-butterfly": ["Lying Bent Leg Groin", "Lying_Bent_Leg_Groin"],
  "yoga-twist": ["Lying Crossover", "Lying_Crossover"],
  "hollow-hold": ["Jackknife Sit-Up", "Jackknife_Sit-Up"],
  "suitcase-carry": ["Farmer's Walk", "Farmers_Walk"],
  "shoulder-dislocate": ["Round The World Shoulder Stretch", "Round_The_World_Shoulder_Stretch"],
  "neck-cars": ["Side Neck Stretch", "Side_Neck_Stretch"],
};

export interface CommonsPhoto {
  file: string;
  name: string;
  credit: string;
  href: string;
}

export const COMMONS_PHOTOS: Record<string, CommonsPhoto> = {
  "down-dog": { file: "Downward-Facing-Dog.JPG", name: "Downward-facing dog (Adho Mukha Svanasana)", credit: "Iveto, CC BY 3.0", href: "https://commons.wikimedia.org/wiki/File:Downward-Facing-Dog.JPG" },
  "yoga-mountain": { file: "Tadasana_Yoga-Asana_Nina-Mel.jpg", name: "Mountain pose (Tadasana)", credit: "Kennguru, CC BY 3.0", href: "https://commons.wikimedia.org/wiki/File:Tadasana_Yoga-Asana_Nina-Mel.jpg" },
  "yoga-cobra": { file: "Bhujangasana_Yoga-Asana_Nina-Mel.jpg", name: "Cobra pose (Bhujangasana)", credit: "Kennguru, CC BY 3.0", href: "https://commons.wikimedia.org/wiki/File:Bhujangasana_Yoga-Asana_Nina-Mel.jpg" },
  "yoga-warrior1": { file: "Virabhadrasana_I_-_Warrior_Pose_I.jpg", name: "Warrior I (Virabhadrasana I)", credit: "OrenBochman, CC BY-SA 3.0", href: "https://commons.wikimedia.org/wiki/File:Virabhadrasana_I_-_Warrior_Pose_I.jpg" },
  "yoga-warrior2": { file: "Virabhadrasana_II_-_Warrior_II_Pose.jpg", name: "Warrior II (Virabhadrasana II)", credit: "lululemon athletica, CC BY 2.0", href: "https://commons.wikimedia.org/wiki/File:Virabhadrasana_II_-_Warrior_II_Pose.jpg" },
  "yoga-triangle": { file: "Trikonasana_Yoga-Asana_Nina-Mel.jpg", name: "Triangle pose (Trikonasana)", credit: "Kennguru, CC BY 3.0", href: "https://commons.wikimedia.org/wiki/File:Trikonasana_Yoga-Asana_Nina-Mel.jpg" },
  "yoga-tree": { file: "Vriksasana_Yoga-Asana_Nina-Mel.jpg", name: "Tree pose (Vrikshasana)", credit: "Kennguru, CC BY 3.0", href: "https://commons.wikimedia.org/wiki/File:Vriksasana_Yoga-Asana_Nina-Mel.jpg" },
  "yoga-child": { file: "Balasana.JPG", name: "Child's pose (Balasana)", credit: "Iveto, CC BY-SA 4.0", href: "https://commons.wikimedia.org/wiki/File:Balasana.JPG" },
  "yoga-bridge": { file: "Setubandhasana_oblique_view.JPG", name: "Bridge pose (Setu Bandhasana)", credit: "Biswarup Ganguly, CC BY 3.0", href: "https://commons.wikimedia.org/wiki/File:Setubandhasana_oblique_view.JPG" },
  "yoga-fold": { file: "Paschimottanasana.jpg", name: "Seated forward fold (Paschimottanasana)", credit: "Joseph RENGER, CC BY-SA 3.0", href: "https://commons.wikimedia.org/wiki/File:Paschimottanasana.jpg" },
  "burpee": { file: "Burpee 2 Squat.jpg", name: "Burpee (squat phase)", credit: "Taco fleur, CC BY-SA 4.0", href: "https://commons.wikimedia.org/wiki/File:Burpee_2_Squat.jpg" },
  "bird-dog": { file: "Bird dog exercise.jpg", name: "Bird dog", credit: "PTPioneer, CC BY 2.0", href: "https://commons.wikimedia.org/wiki/File:Bird_dog_exercise.jpg" },
  "walking": { file: "Young woman walking briskly in Madison, Wisconsin 2020.jpg", name: "Brisk walking", credit: "John Benson, CC BY 2.0", href: "https://commons.wikimedia.org/wiki/File:Young_woman_walking_briskly_in_Madison,_Wisconsin_2020.jpg" },
};

export interface ExtraPhoto {
  url: string;
  name: string;
  credit: string;
  href: string;
}

/**
 * Photos hosted on Flickr under CC BY 2.0 (found through Openverse) for moves
 * the two libraries above do not picture. Same credit rule: author, licence
 * and a link back to the original appear under the demo.
 */
export const EXTRA_PHOTOS: Record<string, ExtraPhoto> = {
  "wall-sit": { url: "https://live.staticflickr.com/2769/4140699165_1a4000e157_b.jpg", name: "Wall sits", credit: "dennis, CC BY 2.0 (Flickr)", href: "https://www.flickr.com/photos/41894190608@N01/4140699165" },
  "landmine-press": { url: "https://live.staticflickr.com/1771/42031004610_f858018dcc_b.jpg", name: "Landmine press", credit: "personaltrainertoronto, CC BY 2.0 (Flickr)", href: "https://www.flickr.com/photos/121183998@N08/42031004610" },
  "sprint": { url: "https://live.staticflickr.com/5097/5583025361_b5b1327110_b.jpg", name: "Hill sprints", credit: "knster, CC BY 2.0 (Flickr)", href: "https://www.flickr.com/photos/87584208@N00/5583025361" },
  "thoracic": { url: "https://live.staticflickr.com/1835/44067004171_45bf7cf066_b.jpg", name: "Thoracic rotation", credit: "personaltrainertoronto, CC BY 2.0 (Flickr)", href: "https://www.flickr.com/photos/121183998@N08/44067004171" },
  "swimming": { url: "https://live.staticflickr.com/1005/702160157_e7c91376d5_b.jpg", name: "Freestyle swimming", credit: "jdlasica, CC BY 2.0 (Flickr)", href: "https://www.flickr.com/photos/36521958135@N01/702160157" },
};

export interface FormMedia {
  /** Image URLs. One for a held pose, two for the start/end of a rep. */
  frames: string[];
  /** Name of the movement actually pictured, so a close match is never passed off as exact. */
  label: string;
  credit: string;
  href: string;
}

const commonsUrl = (file: string) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=640`;

/** Real photographs for an exercise, or null when the library has none yet. */
export function mediaFor(exerciseId: string): FormMedia | null {
  const yoga = COMMONS_PHOTOS[exerciseId];
  if (yoga) {
    return { frames: [commonsUrl(yoga.file)], label: yoga.name, credit: yoga.credit, href: yoga.href };
  }
  const extra = EXTRA_PHOTOS[exerciseId];
  if (extra) {
    return { frames: [extra.url], label: extra.name, credit: extra.credit, href: extra.href };
  }
  const db = DB_PHOTOS[exerciseId];
  if (db) {
    const [name, folder] = db;
    return {
      frames: [`${FREE_EXERCISE_DB_BASE}/${encodeURIComponent(folder)}/0.jpg`, `${FREE_EXERCISE_DB_BASE}/${encodeURIComponent(folder)}/1.jpg`],
      label: name,
      credit: "free-exercise-db, public domain",
      href: FREE_EXERCISE_DB_HREF,
    };
  }
  return null;
}
