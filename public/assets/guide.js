/* ===== CLARITY DESK: guided paths (client) =====
   Works with no AI key, no network call and no database. The content is curated by Soul and Reason
   (tools/src/guidance.json) and inserted here by tools/build_site.py, with each KJV passage taken
   from The 300 Scriptures. Anything a visitor types stays in this page's memory only: it is never
   sent or logged, and it is gone when they clear, leave or reload the page. The one exception is
   "Save to My Space", which the visitor presses themselves: it adds a reflection to My Space
   (window.SRStore, on this device; synced to their account only if they have signed in).
   The AI thinking partner (clarity.js) is offered only when the server says it is switched on. */
(function(){
  var root = document.getElementById('clarity-desk');
  var box = document.getElementById('cd-guide');
  if (!root || !box) return;
  var DATA = {"label": "Curated guidance from Soul and Reason", "pillars": [{"id": "philosophy-of-life", "name": "Philosophy of Life", "question": "What is a life well lived?"}, {"id": "human-psychology", "name": "Human Psychology", "question": "Why do we think, feel and choose the way we do?"}, {"id": "morality-and-ethics", "name": "Morality and Ethics", "question": "What is right, and what does it cost?"}, {"id": "metaphysics", "name": "Metaphysics", "question": "What is real?"}, {"id": "spirituality", "name": "Spirituality", "question": "How does a person live before God?"}, {"id": "biblical-integration", "name": "Biblical Integration", "question": "What happens when the whole person is read through Scripture?"}], "paths": [{"id": "decision", "pillar": "philosophy-of-life", "title": "A decision in front of me", "for": "When you have to choose and every option seems to cost something.", "intro": "Hard decisions rarely feel hard because we lack options. They feel hard because something we value sits on each side. This path will not choose for you. It will help you see what is really being weighed.", "explain": ["Most decisions carry two layers: the facts (money, time, distance, people involved) and the meaning (what each choice says about who you are becoming). Confusion often comes from arguing about the facts when the real tension is in the meaning.", "Scripture does not promise that every road will be easy. It promises direction to the person who keeps asking honestly, and wisdom to the one who admits they lack it."], "questions": ["If you had to explain this decision to someone you trust in two sentences, what would you say?", "What are you afraid of losing on each side?", "Which option would you choose if no one else would ever know or judge it, and why?"], "choice": {"prompt": "Which is closest to where you are right now?", "options": [{"label": "I keep going round in circles", "step": "Write each option at the top of a page. Under each, list what it protects and what it costs. Stop when you have five lines each. Patterns show on paper that stay hidden in the head."}, {"label": "I know what is right but I am afraid", "step": "Name the fear in one sentence, then name the smallest step that would move you toward the right choice. Fear shrinks when it becomes specific and the next step becomes small."}, {"label": "I need more information first", "step": "Write down the two or three facts that would actually change your mind, and who could give you each one. Then set a date by which you will decide, so that gathering does not become hiding."}]}, "scriptures": [{"ref": "Proverbs 3:5–6", "text": "Trust in the LORD with all thine heart; and lean not unto thine own understanding. In all thy ways acknowledge him, and he shall direct thy paths."}, {"ref": "James 1:5", "text": "If any of you lack wisdom, let him ask of God, that giveth to all men liberally, and upbraideth not; and it shall be given him."}, {"ref": "Proverbs 16:9", "text": "A man's heart deviseth his way: but the LORD directeth his steps."}], "practice": ["Give yourself one quiet, unhurried hour with the questions above before you decide.", "Ask one person of proven character, not just one who agrees with you, what they see.", "Decide, then take the first concrete step within 48 hours."], "resources": [{"href": "read-gods-plan.html", "label": "Where are you in God’s plan?"}, {"href": "read-beginning-of-wisdom.html", "label": "The beginning of wisdom is humility"}]}, {"id": "purpose", "pillar": "philosophy-of-life", "title": "I don’t know what my life is for", "for": "When the days are full but feel empty, or you sense you were made for more.", "intro": "Questions about purpose are not a sign that something is wrong with you. They are often the first sign that you are paying attention.", "explain": ["Purpose is rarely found as one grand announcement. More often it is recognised in small faithfulness: the work your hands keep returning to, the needs that move you, the gifts other people keep noticing in you.", "Scripture places purpose first in who you are before what you do. You are described as workmanship, made with intention, and called to walk in what was prepared."], "questions": ["When have you felt most fully alive and useful? What were you doing, and for whom?", "What need in the world do you find you cannot ignore?", "What would you regret not having attempted, ten years from now?"], "choice": {"prompt": "Which is closest to where you are right now?", "options": [{"label": "I feel stuck in my current season", "step": "Before looking for a new door, ask what faithfulness looks like where you already stand. Choose one way to serve well in your present place this week."}, {"label": "I have too many ideas and no direction", "step": "List your ideas, then mark only the ones that serve someone beyond yourself and use a gift others have confirmed. Start with one of those, for thirty days."}, {"label": "I have never really thought about it", "step": "Begin with the three questions above. Write one honest answer to each, without editing yourself. Return to them in a week and notice what has stayed."}]}, "scriptures": [{"ref": "Ephesians 2:10", "text": "For we are his workmanship, created in Christ Jesus unto good works, which God hath before ordained that we should walk in them."}, {"ref": "Micah 6:8", "text": "He hath shewed thee, O man, what is good; and what doth the LORD require of thee, but to do justly, and to love mercy, and to walk humbly with thy God?"}, {"ref": "Proverbs 19:21", "text": "There are many devices in a man's heart; nevertheless the counsel of the LORD, that shall stand."}], "practice": ["Keep a short note for seven days: one moment each day that felt meaningful, and why.", "Ask two people who know you well what they think you are good at.", "Choose one small act of service that matches what you noticed."], "resources": [{"href": "read-the-becoming.html", "label": "The Becoming"}, {"href": "you.html", "label": "Y.O.U., the first book"}]}, {"id": "season", "pillar": "philosophy-of-life", "title": "A season of waiting or change", "for": "When something has ended, nothing new has begun, and you are in between.", "intro": "In-between seasons are some of the most uncomfortable a person can live through. They are also where much of a life is quietly formed.", "explain": ["Waiting is not the same as doing nothing. It is a season in which roots grow before fruit shows. What you build in yourself now, patience, honesty, steadiness, will be what you carry into the next season.", "Scripture speaks of strength that is renewed in waiting, not after it."], "questions": ["What has ended, or is ending, that you have not yet fully let go of?", "What are you hoping the next season will give you?", "What could grow in you during this wait that could not grow any other way?"], "choice": {"prompt": "Which is closest to where you are right now?", "options": [{"label": "I am grieving what ended", "step": "Give the loss its name and its time. Write down what was good about what ended. Grief that is acknowledged moves; grief that is ignored settles in."}, {"label": "I am impatient for what is next", "step": "Choose one thing you can prepare now that the next season will need: a skill, a habit, a relationship. Preparation turns waiting into building."}, {"label": "I feel forgotten", "step": "Read the passages below slowly, once a day this week. Then tell one trusted person how this season really feels."}]}, "scriptures": [{"ref": "Isaiah 40:29–31", "text": "He giveth power to the faint; and to them that have no might he increaseth strength. Even the youths shall faint and be weary, and the young men shall utterly fall: But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint."}, {"ref": "Psalm 27:14", "text": "Wait on the LORD: be of good courage, and he shall strengthen thine heart: wait, I say, on the LORD."}, {"ref": "Lamentations 3:22–26", "text": "It is of the LORD'S mercies that we are not consumed, because his compassions fail not. They are new every morning: great is thy faithfulness. The LORD is my portion, saith my soul; therefore will I hope in him. The LORD is good unto them that wait for him, to the soul that seeketh him. It is good that a man should both hope and quietly wait for the salvation of the LORD."}], "practice": ["Set one small, daily rhythm that steadies you: a walk, a reading, a fixed time to pray.", "Write down one thing each week you have learned in this season.", "Resist the urge to rush into anything just to escape the in-between."], "resources": [{"href": "read-time-and-reality.html", "label": "Time"}, {"href": "the-word.html", "label": "The Word: a daily reading"}]}, {"id": "overwhelm", "pillar": "human-psychology", "title": "My mind will not settle", "for": "When thoughts race, worries pile up and rest will not come.", "intro": "An overwhelmed mind is usually a mind carrying too many unfinished things at once. This path will help you set some of them down, one at a time.", "explain": ["The mind treats every open loop, every unmade decision and unspoken worry, as something to keep holding. Writing things down and choosing what to set aside today gives it permission to rest.", "Scripture does not shame a troubled mind. It points to where the mind can be stayed: on what is true, honest, just and of good report, and on the One who invites the weary to come."], "questions": ["What are the three things weighing on you most right now?", "Which of them can you actually act on today, and which can only be carried or released?", "What would \"enough for today\" look like?"], "choice": {"prompt": "Which is closest to where you are right now?", "options": [{"label": "Too many tasks", "step": "Write every task down. Circle the three that matter most. Do the first one before anything else, and give yourself permission to leave the rest for tomorrow."}, {"label": "Too many worries", "step": "For each worry, write: what I can do about it, and what I cannot. Act on the first list. Hand the second over in prayer, by name."}, {"label": "I don’t know why I feel this way", "step": "Slow down first: breathe slowly for two minutes, drink water, step outside if you can. Then come back to the questions above. Sometimes the body needs settling before the mind can."}]}, "scriptures": [{"ref": "Isaiah 26:3", "text": "Thou wilt keep him in perfect peace, whose mind is stayed on thee: because he trusteth in thee."}, {"ref": "Philippians 4:8", "text": "Finally, brethren, whatsoever things are true, whatsoever things are honest, whatsoever things are just, whatsoever things are pure, whatsoever things are lovely, whatsoever things are of good report; if there be any virtue, and if there be any praise, think on these things."}, {"ref": "Matthew 11:28–30", "text": "Come unto me, all ye that labour and are heavy laden, and I will give you rest. Take my yoke upon you, and learn of me; for I am meek and lowly in heart: and ye shall find rest unto your souls. For my yoke is easy, and my burden is light."}, {"ref": "2 Timothy 1:7", "text": "For God hath not given us the spirit of fear; but of power, and of love, and of a sound mind."}], "practice": ["Write down what is on your mind before you sleep tonight.", "Choose one thing to stop or postpone this week.", "If the weight does not lift over several weeks, or affects your sleep, eating or safety, speak to a doctor or a trusted counsellor."], "resources": [{"href": "read-when-the-lord-is-your-shepherd.html", "label": "When the LORD is your Shepherd"}, {"href": "edifying-room.html", "label": "Write to a real person in the Edifying Room"}]}, {"id": "blind-spots", "pillar": "human-psychology", "title": "I might be seeing this one-sidedly", "for": "When you suspect your view of a person or situation may not be the whole picture.", "intro": "Every mind has blind spots. We notice what agrees with us, remember what flatters us and rush to conclusions. Admitting this is not weakness; it is the beginning of wisdom.", "explain": ["One common pattern is confirmation bias: once we hold a view, we look for evidence that supports it and overlook what does not. Another is answering before we have fully heard.", "Scripture names both: the one who answers a matter before hearing it, and the prudent person who looks well to their going."], "questions": ["What do you currently believe about this situation or person?", "What evidence might point the other way, if you were honest?", "Whose perspective have you not yet really heard?"], "choice": {"prompt": "Which is closest to where you are right now?", "options": [{"label": "In a conflict with someone", "step": "Write the other person’s side as fairly as you can, as if you had to defend it. Then ask them one genuine question before you respond."}, {"label": "Making a judgement or decision", "step": "Before you decide, look for one piece of information that would prove you wrong. If you cannot find any, ask someone who disagrees with you."}, {"label": "About myself", "step": "Ask one trusted person: \"Is there something about me that I don’t see?\" Then listen without defending yourself."}]}, "scriptures": [{"ref": "Proverbs 18:13", "text": "He that answereth a matter before he heareth it, it is folly and shame unto him."}, {"ref": "Proverbs 18:15", "text": "The heart of the prudent getteth knowledge; and the ear of the wise seeketh knowledge."}, {"ref": "Proverbs 14:15", "text": "The simple believeth every word: but the prudent man looketh well to his going."}, {"ref": "1 Thessalonians 5:21", "text": "Prove all things; hold fast that which is good."}], "practice": ["In your next disagreement, repeat back what you heard before you reply.", "Read one thoughtful view that differs from yours this week.", "Notice when you feel certain very quickly, and pause there."], "resources": [{"href": "read-confirmation-bias.html", "label": "Confirmation Bias"}, {"href": "read-cognitive-biases.html", "label": "Cognitive biases"}]}, {"id": "reactions", "pillar": "human-psychology", "title": "Why do I react the way I do?", "for": "When anger, withdrawal or anxiety shows up faster than you can think.", "intro": "Your temperament shapes how quickly you react and in which direction. It explains a great deal, but it is not destiny.", "explain": ["Some people flare up, some shut down, some over-think, some over-please. These patterns often formed for good reasons, to protect or cope, and continue long after the reason has passed.", "Scripture values the one who rules their own spirit more than the one who takes a city. Self-control is described as strength, not repression."], "questions": ["Describe the last time you reacted in a way you regretted. What happened just before?", "What were you feeling underneath the reaction (hurt, fear, shame, tiredness)?", "What would you have liked to do instead?"], "choice": {"prompt": "Which is closest to your usual pattern?", "options": [{"label": "I flare up", "step": "Practise a pause: when you feel the heat rise, say \"Let me come back to this\" and step away for ten minutes before responding."}, {"label": "I shut down or withdraw", "step": "Practise naming one feeling out loud to someone safe, even just \"I’m finding this hard to talk about.\""}, {"label": "I worry and over-think", "step": "Give the worry a set time: fifteen minutes to think and write it through, then close the page and do something with your hands."}]}, "scriptures": [{"ref": "Proverbs 16:32", "text": "He that is slow to anger is better than the mighty; and he that ruleth his spirit than he that taketh a city."}, {"ref": "Proverbs 25:28", "text": "He that hath no rule over his own spirit is like a city that is broken down, and without walls."}, {"ref": "James 1:19", "text": "Wherefore, my beloved brethren, let every man be swift to hear, slow to speak, slow to wrath:"}, {"ref": "Proverbs 20:5", "text": "Counsel in the heart of man is like deep water; but a man of understanding will draw it out."}], "practice": ["Notice your early warning signs this week: tight jaw, racing thoughts, wanting to leave.", "Choose your pause in advance, so it is ready when you need it.", "Repair quickly when you get it wrong: a simple, honest apology."], "resources": [{"href": "read-temperament-not-destiny.html", "label": "Temperament is not destiny"}]}, {"id": "costly-right", "pillar": "morality-and-ethics", "title": "Doing the right thing will cost me", "for": "When honesty or integrity might cost you money, position, approval or a relationship.", "intro": "Few moral choices are hard because we cannot tell right from wrong. They are hard because the right thing has a price.", "explain": ["Integrity means being one person in every room. It is built in small choices long before it is tested in large ones.", "Scripture is honest that doing right may not pay quickly. It also says that better is a little with righteousness than great revenues without right, and that those who do not grow weary will reap in due season."], "questions": ["What exactly is the right thing here, said plainly?", "What will it cost you, realistically, not in the worst imagined case?", "What will it cost you, and others, if you do not do it?"], "choice": {"prompt": "Which is closest to where you are right now?", "options": [{"label": "I am being asked to do something wrong", "step": "Decide now what you will say, in one calm sentence, so you are not deciding under pressure. If it involves law or safety, find out who you can report it to."}, {"label": "I have already done something wrong", "step": "Write down what you did and who it affected. Consider what honest repair would look like, and take the first step, even if it is only admitting it to one person."}, {"label": "I am afraid of what people will think", "step": "Ask whose approval you are seeking. Then picture yourself five years from now: which choice will you be glad you made?"}]}, "scriptures": [{"ref": "Proverbs 11:3", "text": "The integrity of the upright shall guide them: but the perverseness of transgressors shall destroy them."}, {"ref": "Proverbs 16:8", "text": "Better is a little with righteousness than great revenues without right."}, {"ref": "Micah 6:8", "text": "He hath shewed thee, O man, what is good; and what doth the LORD require of thee, but to do justly, and to love mercy, and to walk humbly with thy God?"}, {"ref": "Galatians 6:9", "text": "And let us not be weary in well doing: for in due season we shall reap, if we faint not."}], "practice": ["Talk it through with one person of proven integrity.", "Do the right thing in the smallest available way first.", "Write down why you chose it, so you remember when the cost comes."], "resources": [{"href": "read-the-crowd-is-not-always-right.html", "label": "The crowd is not always right"}, {"href": "read-salt-and-light.html", "label": "Salt and light"}]}, {"id": "hurt", "pillar": "morality-and-ethics", "title": "Someone hurt me", "for": "When you are carrying an injury from someone and do not know what to do with it.", "intro": "Being hurt is real, and what was done to you matters. Forgiveness, when it comes, does not pretend otherwise.", "explain": ["Forgiveness is releasing the debt someone owes you: giving up the right to repay them. It is not saying the wrong was acceptable, and it is not the same as trusting them again or staying in harm’s way.", "Scripture asks us to forgive as we have been forgiven, and also to put away bitterness, which harms the one who carries it most."], "questions": ["What happened, and how did it affect you?", "What do you feel they owe you?", "What would it mean for you, not for them, to be free of this?"], "choice": {"prompt": "Which is closest to where you are right now?", "options": [{"label": "I am still very angry", "step": "Anger is not a sin in itself. Write down what you are angry about, all of it, then decide what you will not do with that anger (repay, gossip, plot). Forgiveness can come later."}, {"label": "I want to forgive but cannot", "step": "Forgiveness is often a decision repeated many times before it becomes a feeling. Begin by praying for the willingness, and say the person’s name in that prayer."}, {"label": "I am still in danger from them", "step": "Your safety comes first. Forgiving someone does not mean staying near them. Please speak to someone you trust, or contact local emergency or support services."}]}, "scriptures": [{"ref": "Colossians 3:13", "text": "Forbearing one another, and forgiving one another, if any man have a quarrel against any: even as Christ forgave you, so also do ye."}, {"ref": "Ephesians 4:29–32", "text": "Let no corrupt communication proceed out of your mouth, but that which is good to the use of edifying, that it may minister grace unto the hearers. And grieve not the holy Spirit of God, whereby ye are sealed unto the day of redemption. Let all bitterness, and wrath, and anger, and clamour, and evil speaking, be put away from you, with all malice: And be ye kind one to another, tenderhearted, forgiving one another, even as God for Christ's sake hath forgiven you."}, {"ref": "Matthew 18:21–22", "text": "Then came Peter to him, and said, Lord, how oft shall my brother sin against me, and I forgive him? till seven times? Jesus saith unto him, I say not unto thee, Until seven times: but, Until seventy times seven."}], "practice": ["Write a letter to the person that you do not send. Say everything.", "Choose one boundary that protects you going forward.", "Notice, without judging yourself, how often the hurt returns, and bring it back to God each time."], "resources": [{"href": "read-where-love-lives.html", "label": "Where love lives"}, {"href": "edifying-room.html", "label": "Write to a real person in the Edifying Room"}]}, {"id": "pressure", "pillar": "morality-and-ethics", "title": "Everyone around me thinks otherwise", "for": "When the crowd, at work, online, among friends or family, pulls one way and your conscience another.", "intro": "The crowd is not always wrong. It is not always right either. The question is not who is louder but what is true.", "explain": ["Belonging matters deeply to people, and that is why pressure to conform is so strong. Standing apart can feel like losing your place.", "Scripture calls us not to be conformed to this world, but transformed by the renewing of the mind, and to choose whom we will serve."], "questions": ["What is the crowd saying or doing, and what is your conscience saying?", "What evidence or conviction supports your view?", "Who else, even one person, sees it the way you do?"], "choice": {"prompt": "Which is closest to where you are right now?", "options": [{"label": "I am going along to fit in", "step": "Choose one small, quiet way to act on your conviction this week, without arguing. Small faithfulness builds the courage for larger moments."}, {"label": "I am not sure who is right", "step": "Test both views honestly: what does Scripture say, what does the evidence show, what do wise people you respect think? Hold fast to what proves good."}, {"label": "I feel alone in this", "step": "Find one person who shares your conviction and talk with them. Choose your company deliberately, because it shapes you."}]}, "scriptures": [{"ref": "Romans 12:2", "text": "And be not conformed to this world: but be ye transformed by the renewing of your mind, that ye may prove what is that good, and acceptable, and perfect, will of God."}, {"ref": "Proverbs 13:20", "text": "He that walketh with wise men shall be wise: but a companion of fools shall be destroyed."}, {"ref": "Joshua 24:14–15", "text": "Now therefore fear the LORD, and serve him in sincerity and in truth: and put away the gods which your fathers served on the other side of the flood, and in Egypt; and serve ye the LORD. And if it seem evil unto you to serve the LORD, choose you this day whom ye will serve; whether the gods which your fathers served that were on the other side of the flood, or the gods of the Amorites, in whose land ye dwell: but as for me and my house, we will serve the LORD."}], "practice": ["Write your conviction in one sentence and keep it where you will see it.", "Disagree respectfully when it matters; stay silent when it does not.", "Spend time this week with people who strengthen you."], "resources": [{"href": "read-the-crowd-is-not-always-right.html", "label": "The crowd is not always right"}]}, {"id": "meaning", "pillar": "metaphysics", "title": "Is any of this real or meaningful?", "for": "When the world feels random, or you wonder whether anything is behind it all.", "intro": "The question \"Is there anything more?\" is one of the oldest human questions. Asking it honestly is part of the search, not a failure of it.", "explain": ["Philosophy and Scripture both notice the same things: order in the universe, the strangeness of consciousness, and a moral sense that seems to point beyond us.", "The Bible speaks of creation as a message, the heavens declaring glory day after day, and of God as not far from every one of us."], "questions": ["What made you start asking this question now?", "What, in your experience, points toward meaning, and what against it?", "If there were a God who wanted to be found, what would you hope that God would be like?"], "choice": {"prompt": "Which is closest to where you are right now?", "options": [{"label": "I am thinking it through intellectually", "step": "Read one of the pieces below slowly, then write down the strongest argument on each side. Honest searching welcomes the hardest questions."}, {"label": "Something happened that shook me", "step": "Big questions often arrive after loss or shock. Be gentle with yourself, and consider talking it through with someone in the Edifying Room."}, {"label": "I feel empty more than confused", "step": "Spend time this week outdoors, looking up. Read Psalm 19 slowly. Sometimes meaning is felt before it is understood."}]}, "scriptures": [{"ref": "Psalm 19:1–4", "text": "The heavens declare the glory of God; and the firmament sheweth his handywork. Day unto day uttereth speech, and night unto night sheweth knowledge. There is no speech nor language, where their voice is not heard. Their line is gone out through all the earth, and their words to the end of the world. In them hath he set a tabernacle for the sun,"}, {"ref": "Acts 17:24–28", "text": "God that made the world and all things therein, seeing that he is Lord of heaven and earth, dwelleth not in temples made with hands; Neither is worshipped with men's hands, as though he needed any thing, seeing he giveth to all life, and breath, and all things; And hath made of one blood all nations of men for to dwell on all the face of the earth, and hath determined the times before appointed, and the bounds of their habitation; That they should seek the Lord, if haply they might feel after him, and find him, though he be not far from every one of us: For in him we live, and move, and have our being; as certain also of your own poets have said, For we are also his offspring."}, {"ref": "Psalm 8:3–6", "text": "When I consider thy heavens, the work of thy fingers, the moon and the stars, which thou hast ordained; What is man, that thou art mindful of him? and the son of man, that thou visitest him? For thou hast made him a little lower than the angels, and hast crowned him with glory and honour. Thou madest him to have dominion over the works of thy hands; thou hast put all things under his feet:"}], "practice": ["Write down the question in your own words and keep returning to it.", "Read one piece below this week.", "Talk with someone who has wrestled with the same question."], "resources": [{"href": "read-the-nature-of-reality.html", "label": "Mind and matter"}, {"href": "read-reality.html", "label": "Reality"}, {"href": "subject-metaphysics.html", "label": "Metaphysics: What is real?"}]}, {"id": "time", "pillar": "metaphysics", "title": "Life is passing too quickly", "for": "When the years seem to slip away, or you are aware of how short life is.", "intro": "An awareness of time passing can feel heavy. It can also clarify what really matters.", "explain": ["We cannot add hours to the day, but we can choose what fills them. The sense that time is running out is often an invitation to live more deliberately, not more frantically.", "Scripture holds two truths together: our days are brief, and God is from everlasting to everlasting. The outward may perish while the inward is renewed day by day."], "questions": ["What do you most want your time to be spent on?", "Where does your time actually go in a typical week?", "What would you start, stop or restore if you took your days seriously?"], "choice": {"prompt": "Which is closest to where you are right now?", "options": [{"label": "I feel I have wasted time", "step": "Regret can become a teacher. Write down what you learned from the years you regret, then choose one thing to do differently starting this week."}, {"label": "I am afraid of getting older or dying", "step": "Name the fear honestly. Read 2 Corinthians 4:16–18 slowly, and talk with someone you trust about what you are afraid of."}, {"label": "I am simply too busy", "step": "Look at your week and remove or delay one commitment that does not reflect what matters most."}]}, "scriptures": [{"ref": "Psalm 90:1–2", "text": "LORD, thou hast been our dwelling place in all generations. Before the mountains were brought forth, or ever thou hadst formed the earth and the world, even from everlasting to everlasting, thou art God."}, {"ref": "2 Corinthians 4:16–18", "text": "For which cause we faint not; but though our outward man perish, yet the inward man is renewed day by day. For our light affliction, which is but for a moment, worketh for us a far more exceeding and eternal weight of glory; While we look not at the things which are seen, but at the things which are not seen: for the things which are seen are temporal; but the things which are not seen are eternal."}, {"ref": "Ecclesiastes 9:10", "text": "Whatsoever thy hand findeth to do, do it with thy might; for there is no work, nor device, nor knowledge, nor wisdom, in the grave, whither thou goest."}], "practice": ["Track how you spend your time for three days, without judging it.", "Give your best hour each day to what matters most.", "Do one thing this week you have been putting off for years."], "resources": [{"href": "read-time-and-reality.html", "label": "Time"}, {"href": "read-infinity.html", "label": "Infinity"}]}, {"id": "unseen", "pillar": "metaphysics", "title": "I struggle to believe in what I cannot see", "for": "When faith feels hard because the unseen seems too far from everyday life.", "intro": "Doubt is not the opposite of faith. Many people of deep faith have walked through seasons of honest doubt.", "explain": ["We already trust many unseen things: love, thought, conscience, the inner life. The question is whether the unseen also includes a Person.", "Scripture describes faith as the substance of things hoped for and the evidence of things not seen, and says that God rewards those who diligently seek."], "questions": ["What specifically makes belief hard for you right now?", "What, if anything, has ever made the unseen feel real to you?", "What would it look like to seek honestly, without pretending?"], "choice": {"prompt": "Which is closest to where you are right now?", "options": [{"label": "My doubts are intellectual", "step": "Write your hardest question down plainly. Look for a thoughtful answer from someone who takes the question seriously, and do not settle for easy ones on either side."}, {"label": "I am hurt or disappointed with God", "step": "Tell God plainly how you feel. The Psalms are full of honest complaint. Disappointment spoken honestly is still a kind of prayer."}, {"label": "I used to believe and feel lost now", "step": "Return to one simple practice you once found meaningful, a psalm, a prayer, a quiet walk, and do it without expecting anything for a week."}]}, "scriptures": [{"ref": "Hebrews 11:1–6", "text": "Now faith is the substance of things hoped for, the evidence of things not seen. For by it the elders obtained a good report. Through faith we understand that the worlds were framed by the word of God, so that things which are seen were not made of things which do appear. By faith Abel offered unto God a more excellent sacrifice than Cain, by which he obtained witness that he was righteous, God testifying of his gifts: and by it he being dead yet speaketh. By faith Enoch was translated that he should not see death; and was not found, because God had translated him: for before his translation he had this testimony, that he pleased God. But without faith it is impossible to please him: for he that cometh to God must believe that he is, and that he is a rewarder of them that diligently seek him."}, {"ref": "Psalm 139:1–6", "text": "O LORD, thou hast searched me, and known me. Thou knowest my downsitting and mine uprising, thou understandest my thought afar off. Thou compassest my path and my lying down, and art acquainted with all my ways. For there is not a word in my tongue, but, lo, O LORD, thou knowest it altogether. Thou hast beset me behind and before, and laid thine hand upon me. Such knowledge is too wonderful for me; it is high, I cannot attain unto it."}, {"ref": "Isaiah 55:8–9", "text": "For my thoughts are not your thoughts, neither are your ways my ways, saith the LORD. For as the heavens are higher than the earth, so are my ways higher than your ways, and my thoughts than your thoughts."}], "practice": ["Seek honestly: read one Gospel slowly this month.", "Speak your doubts to someone safe rather than carrying them alone.", "Pray even an uncertain prayer: \"If You are there, help me find You.\""], "resources": [{"href": "read-consciousness.html", "label": "Consciousness"}, {"href": "subject-metaphysics.html", "label": "Metaphysics: What is real?"}]}, {"id": "far-from-god", "pillar": "spirituality", "title": "God feels far away", "for": "When prayer feels empty, or you feel distant from God.", "intro": "Feeling far from God is a common experience, even among people whose faith runs deep. The Psalms give it words.", "explain": ["Distance can come from many places: tiredness, grief, unconfessed wrong, busyness, or simply a dry season with no clear cause.", "Scripture promises that God is near to all who call on Him in truth, and invites us to draw near, with a promise that He will draw near in return."], "questions": ["When did you last feel close to God? What was different then?", "Is there anything you have been avoiding bringing to God?", "What would drawing near look like for you, in one small step?"], "choice": {"prompt": "Which is closest to where you are right now?", "options": [{"label": "I have drifted through busyness", "step": "Set aside ten unhurried minutes each morning this week. Read one psalm, then sit in silence for a few minutes before you pray."}, {"label": "Something is between me and God", "step": "Name it honestly in prayer. Confession is not a punishment; it is a return. Consider talking with a pastor or trusted friend."}, {"label": "I don’t know why I feel this way", "step": "Dry seasons happen. Keep showing up in small ways: read, pray briefly, gather with others. Faithfulness in the dry season is still faithfulness."}]}, "scriptures": [{"ref": "Psalm 42:5", "text": "Why art thou cast down, O my soul? and why art thou disquieted within me? hope thou in God: for I shall yet praise him for the help of his countenance."}, {"ref": "James 4:8", "text": "Draw nigh to God, and he will draw nigh to you. Cleanse your hands, ye sinners; and purify your hearts, ye double minded."}, {"ref": "Psalm 145:18", "text": "The LORD is nigh unto all them that call upon him, to all that call upon him in truth."}, {"ref": "Deuteronomy 4:29", "text": "But if from thence thou shalt seek the LORD thy God, thou shalt find him, if thou seek him with all thy heart and with all thy soul."}], "practice": ["Pray one honest sentence each day, even if it is \"I feel far from You.\"", "Read Psalm 42 slowly this week.", "Join others in worship or prayer, even if you do not feel like it."], "resources": [{"href": "read-when-the-lord-is-your-shepherd.html", "label": "When the LORD is your Shepherd"}, {"href": "the-word.html", "label": "The Word: a daily reading"}]}, {"id": "weary", "pillar": "spirituality", "title": "I am tired and running on empty", "for": "When you have been giving for a long time and have little left.", "intro": "Weariness is not failure. It is a signal that something needs to be restored.", "explain": ["People who care deeply often give past the point of what they have. Rest is not laziness; it is part of how we were made.", "Jesus invites the weary and heavy laden to come and find rest. The Shepherd in Psalm 23 makes His sheep lie down and restores the soul."], "questions": ["What has been taking the most from you lately?", "What used to restore you that you have stopped doing?", "Who could share some of the load?"], "choice": {"prompt": "Which is closest to where you are right now?", "options": [{"label": "Physically exhausted", "step": "Begin with the body: protect your sleep for the next seven nights, eat regularly, step outside each day. If exhaustion continues, see a doctor."}, {"label": "Emotionally drained", "step": "Choose one person to tell honestly how you are. Then choose one thing to say no to this week."}, {"label": "Spiritually dry", "step": "Lay down the pressure to feel anything. Read Matthew 11:28–30 slowly each day this week and simply accept the invitation to rest."}]}, "scriptures": [{"ref": "Matthew 11:28–30", "text": "Come unto me, all ye that labour and are heavy laden, and I will give you rest. Take my yoke upon you, and learn of me; for I am meek and lowly in heart: and ye shall find rest unto your souls. For my yoke is easy, and my burden is light."}, {"ref": "Isaiah 40:29–31", "text": "He giveth power to the faint; and to them that have no might he increaseth strength. Even the youths shall faint and be weary, and the young men shall utterly fall: But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint."}, {"ref": "Psalm 23:1–3", "text": "The LORD is my shepherd; I shall not want. He maketh me to lie down in green pastures: he leadeth me beside the still waters. He restoreth my soul: he leadeth me in the paths of righteousness for his name's sake."}, {"ref": "Psalm 62:1–2", "text": "Truly my soul waiteth upon God: from him cometh my salvation. He only is my rock and my salvation; he is my defence; I shall not be greatly moved."}], "practice": ["Schedule rest as you would a meeting.", "Ask for help with one specific thing.", "If tiredness lasts for weeks or comes with low mood that will not lift, please speak to a doctor."], "resources": [{"href": "read-cup-runneth-over.html", "label": "My cup runneth over"}, {"href": "read-when-the-lord-is-your-shepherd.html", "label": "When the LORD is your Shepherd"}]}, {"id": "calling", "pillar": "spirituality", "title": "What would God have me do?", "for": "When you want to obey but are unsure what is being asked of you.", "intro": "\"What would You have me do?\" is one of the most important questions a person can ask God. It is often answered one step at a time.", "explain": ["Guidance usually comes through several voices together: Scripture, prayer, wise counsel, circumstances, and the gifts and desires God has placed in you.", "Scripture asks us to present ourselves as a living sacrifice, to seek first the kingdom, and to commit our works to the Lord so that our thoughts are established."], "questions": ["What do you already know God has asked of you, that you may not yet have done?", "What desire keeps returning when you pray?", "What would obedience cost you, and are you willing?"], "choice": {"prompt": "Which is closest to where you are right now?", "options": [{"label": "I sense something but I am unsure", "step": "Write down what you sense. Test it against Scripture, pray over it for a set time, and share it with one mature believer before acting."}, {"label": "I know, but I am resisting", "step": "Name what you are afraid of losing. Then take the first small step of obedience, and trust the rest to be made clear on the way."}, {"label": "I hear nothing", "step": "Do the next right thing in front of you, faithfully. Direction often comes to those already in motion."}]}, "scriptures": [{"ref": "Romans 12:1", "text": "I beseech you therefore, brethren, by the mercies of God, that ye present your bodies a living sacrifice, holy, acceptable unto God, which is your reasonable service."}, {"ref": "Proverbs 16:3", "text": "Commit thy works unto the LORD, and thy thoughts shall be established."}, {"ref": "Matthew 6:33", "text": "But seek ye first the kingdom of God, and his righteousness; and all these things shall be added unto you."}], "practice": ["Pray Saul’s question each morning this week: \"Lord, what would You have me do?\"", "Take one step of obedience you already know about.", "Seek the counsel of someone further along in faith."], "resources": [{"href": "read-what-would-you-have-me-do.html", "label": "What would You have me do?"}, {"href": "read-spiritual-roles.html", "label": "Spiritual roles and responsibilities"}]}, {"id": "identity", "pillar": "biblical-integration", "title": "I don’t know who I am", "for": "When you feel defined by others, by your past or by what you do, and want to know who you really are.", "intro": "The question \"Who am I?\" sits underneath many others. How you answer it shapes how you live.", "explain": ["We often take our identity from roles, achievements, failures or the opinions of others. Each of these can change, and when they do, we feel lost.", "Scripture begins with identity: made in the image of God, fearfully and wonderfully made, known from before birth, and called a child rather than a slave."], "questions": ["What words have you used to describe yourself, and where did they come from?", "Which of those words are true, and which were simply spoken over you?", "What would change if you believed you were made with intention and loved?"], "choice": {"prompt": "Which is closest to where you are right now?", "options": [{"label": "I am defined by my past", "step": "Write down one thing from your past that still names you. Then read Romans 8:1 and 2 Corinthians 5:17 thoughtfully. Your past is part of your story, not the whole of your name."}, {"label": "I am defined by what others think", "step": "For one week, notice each time you change yourself to win approval. Ask: what would I do if I were already accepted?"}, {"label": "I am defined by what I do", "step": "Imagine losing your role or work tomorrow. What would remain? Write that down. That is closer to who you are."}]}, "scriptures": [{"ref": "Psalm 139:13–16", "text": "For thou hast possessed my reins: thou hast covered me in my mother's womb. I will praise thee; for I am fearfully and wonderfully made: marvellous are thy works; and that my soul knoweth right well. My substance was not hid from thee, when I was made in secret, and curiously wrought in the lowest parts of the earth. Thine eyes did see my substance, yet being unperfect; and in thy book all my members were written, which in continuance were fashioned, when as yet there was none of them."}, {"ref": "Genesis 1:26–27", "text": "And God said, Let us make man in our image, after our likeness: and let them have dominion over the fish of the sea, and over the fowl of the air, and over the cattle, and over all the earth, and over every creeping thing that creepeth upon the earth. So God created man in his own image, in the image of God created he him; male and female created he them."}, {"ref": "Romans 8:15–16", "text": "For ye have not received the spirit of bondage again to fear; but ye have received the Spirit of adoption, whereby we cry, Abba, Father. The Spirit itself beareth witness with our spirit, that we are the children of God:"}, {"ref": "1 Samuel 16:7", "text": "But the LORD said unto Samuel, Look not on his countenance, or on the height of his stature; because I have refused him: for the LORD seeth not as man seeth; for man looketh on the outward appearance, but the LORD looketh on the heart."}], "practice": ["Read Psalm 139 slowly each day this week.", "Write down three things that are true of you regardless of performance.", "Spend time with people who see you clearly and kindly."], "resources": [{"href": "you.html", "label": "Y.O.U.: Unveiling Your Identity, Purpose and Infinite Potential"}, {"href": "read-fourteen-lives.html", "label": "14 lives that carried divine weight"}]}, {"id": "suffering", "pillar": "biblical-integration", "title": "Why is this happening to me?", "for": "When you are going through something painful and cannot see a reason.", "intro": "This path does not offer an easy answer to suffering. Scripture itself does not. It offers company, perspective and hope.", "explain": ["Many lives in Scripture passed through seasons that made no sense at the time: Joseph sold by his brothers, Job losing everything, David hunted. Some understood later; some never fully did.", "Scripture does not say that everything is good. It says that God can work all things together for good, and that what others meant for evil, God can turn."], "questions": ["What are you going through, in plain words?", "What is hardest about it: the pain itself, the not knowing why, or the feeling of being alone in it?", "What has helped you, even a little, so far?"], "choice": {"prompt": "Which is closest to where you are right now?", "options": [{"label": "I need comfort more than answers", "step": "Let yourself be comforted. Read Psalm 34:17–19 slowly. Tell one person how you really are, and let them simply be with you."}, {"label": "I want to understand", "step": "Read the story of Joseph (Genesis 37 to 50) over the next weeks. Notice where God was present before anyone could see it."}, {"label": "I am angry", "step": "Bring your anger honestly to God. The Psalms show it is allowed. Write your complaint down in full, then read Psalm 34:17–19."}]}, "scriptures": [{"ref": "Genesis 50:20", "text": "But as for you, ye thought evil against me; but God meant it unto good, to bring to pass, as it is this day, to save much people alive."}, {"ref": "Romans 8:28–29", "text": "And we know that all things work together for good to them that love God, to them who are the called according to his purpose. For whom he did foreknow, he also did predestinate to be conformed to the image of his Son, that he might be the firstborn among many brethren."}, {"ref": "Psalm 34:17–19", "text": "The righteous cry, and the LORD heareth, and delivereth them out of all their troubles. The LORD is nigh unto them that are of a broken heart; and saveth such as be of a contrite spirit. Many are the afflictions of the righteous: but the LORD delivereth him out of them all."}, {"ref": "James 1:2–4", "text": "My brethren, count it all joy when ye fall into divers temptations; Knowing this, that the trying of your faith worketh patience. But let patience have her perfect work, that ye may be perfect and entire, lacking nothing."}], "practice": ["Let others help: accept one offer of support this week.", "Keep a note of small mercies you notice, however small.", "If the pain is overwhelming, please reach out to a real person through the Edifying Room or someone near you."], "resources": [{"href": "read-fourteen-lives.html", "label": "14 lives that carried divine weight"}, {"href": "edifying-room.html", "label": "Write to a real person in the Edifying Room"}]}, {"id": "relationships", "pillar": "biblical-integration", "title": "A relationship is strained", "for": "When things are tense with a spouse, family member, friend or colleague.", "intro": "Strained relationships weigh on us because people matter. This path will help you see your part, and what love might ask of you now.", "explain": ["Most strain comes from unmet expectations, misunderstandings, or hurts that have not been spoken. Usually both people carry part of it.", "Scripture describes love that is patient and kind, that does not keep a record of wrongs, and calls us to follow after the things which make for peace."], "questions": ["What is the strain about, as plainly as you can put it?", "What part might you have played, even a small one?", "What do you most want from this relationship going forward?"], "choice": {"prompt": "Which is closest to where you are right now?", "options": [{"label": "We keep arguing", "step": "Choose a calm moment, not during a conflict. Begin with \"I feel\" rather than \"You always.\" Ask what they need from you, and listen fully before you answer."}, {"label": "We have gone silent", "step": "Take one small step toward reconnection: a kind message, a short visit, a simple question about their life. You do not need to solve everything at once."}, {"label": "I am being treated badly", "step": "Love does not require you to accept harm. If you feel unsafe, please speak to someone you trust or contact local support services. Otherwise, name one clear boundary and keep it."}]}, "scriptures": [{"ref": "1 Corinthians 13:4–7", "text": "Charity suffereth long, and is kind; charity envieth not; charity vaunteth not itself, is not puffed up, Doth not behave itself unseemly, seeketh not her own, is not easily provoked, thinketh no evil; Rejoiceth not in iniquity, but rejoiceth in the truth; Beareth all things, believeth all things, hopeth all things, endureth all things."}, {"ref": "Proverbs 15:1", "text": "A soft answer turneth away wrath: but grievous words stir up anger."}, {"ref": "Romans 14:19", "text": "Let us therefore follow after the things which make for peace, and things wherewith one may edify another."}, {"ref": "Matthew 7:12", "text": "Therefore all things whatsoever ye would that men should do to you, do ye even so to them: for this is the law and the prophets."}], "practice": ["Pray for the other person by name each day this week.", "Apologise specifically for your part, without adding \"but\".", "Do one kind thing for them that asks for nothing back."], "resources": [{"href": "read-where-love-lives.html", "label": "Where love lives"}, {"href": "edifying-room.html", "label": "Write to a real person in the Edifying Room"}]}]};
  function fail(){
    box.hidden = false; box.textContent = '';
    box.appendChild(el('span', 'gd-badge', 'Curated guidance from Soul and Reason'));
    var p = el('p', null, 'The guided paths could not open. Please reload the page. You can still ');
    p.setAttribute('role', 'alert'); p.style.marginTop = '14px';
    p.appendChild(link('edifying-room.html#edifying-room', 'write to a real person in the Edifying Room'));
    p.appendChild(document.createTextNode(', or '));
    p.appendChild(link('edifying-room.html#talk-to-a-person', 'reach the team directly'));
    p.appendChild(document.createTextNode('.'));
    box.appendChild(p);
  }
  if (!DATA || !DATA.paths || !DATA.paths.length){ fail(); return; }
  var QUICK_EXIT_URL = 'https://www.google.com/';
  var STEPS = ['Understand', 'Reflect', 'Where you are', 'Scripture', 'Next steps'];
  var aiBox = document.getElementById('cd-ai');
  var aiOn = root.getAttribute('data-ai') === 'on';
  var PILLARS = {}; DATA.pillars.forEach(function(p){ PILLARS[p.id] = p; });
  var PATHS = {}; DATA.paths.forEach(function(p){ PATHS[p.id] = p; });

  /* state lives only here */
  function fresh(){ return { view: 'home', pillar: null, path: null, step: 0, answers: {}, choice: null, crisis: null, q: '', prompt: 0, refl: '', savedId: null, back: 'home', from: null, ref: null }; }
  var st = fresh();
  var PROMPTS = [
    'What is weighing on you most today?',
    'If you were completely honest with God right now, what would you say?',
    'Where have you seen goodness this week, even in a small way?',
    'What is one thing you want to change, and what would the first step be?',
    'What are you afraid of, and what do you know to be true about it?'
  ];

  function el(tag, cls, text){ var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(cls, text, fn){ var b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function link(href, text){ var a = el('a', null, text); a.href = href; return a; }
  function heading(text){ var h = el('h3', null, text); h.tabIndex = -1; return h; }
  function badge(){ return el('span', 'gd-badge', DATA.label || 'Curated guidance from Soul and Reason'); }
  function card(kicker, title, sub, fn, extra){
    var b = btn('gd-card' + (extra ? ' ' + extra : ''), null, fn);
    if (kicker) b.appendChild(el('span', 'k', kicker));
    b.appendChild(el('strong', null, title));
    if (sub) b.appendChild(el('span', null, sub));
    return b;
  }

  function go(view, opts){
    opts = opts || {};
    st.view = view;
    if (opts.pillar !== undefined) st.pillar = opts.pillar;
    if (opts.path !== undefined){ st.path = opts.path; st.step = 0; st.answers = {}; st.choice = null; st.crisis = null; st.savedId = null; }
    render(true);
  }
  function render(focus){
    try {
      box.textContent = '';
      var v = st.view;
      if (v === 'home') home();
      else if (v === 'situations') situations();
      else if (v === 'pillars') pillars();
      else if (v === 'pillar') pillar();
      else if (v === 'human') human();
      else if (v === 'path') path();
      else if (v === 'reflect') reflection();
      else if (v === 'search') results();
      else if (v === 'crisis') crisisView();
      else if (v === 'sent') sent();
      meta();
      if (focus){ var h = box.querySelector('h3'); if (h) h.focus({preventScroll:true}); scrollIntoViewIfNeeded(); }
    } catch (e) { fail(); }
  }
  function scrollIntoViewIfNeeded(){
    var r = box.getBoundingClientRect();
    if (r.top < 0 || r.top > window.innerHeight * 0.6) box.scrollIntoView({block:'start', behavior: smooth() ? 'smooth' : 'auto'});
  }
  function smooth(){ return !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }

  /* ---------- views ---------- */
  function home(){
    box.appendChild(badge());
    box.appendChild(heading('Where would you like to begin?'));
    box.appendChild(el('p', 'gd-sub', 'Each guided path takes about ten minutes: a short explanation, a few honest questions, Scripture in the King James Version and practical next steps. Nothing you type leaves this page unless you choose to save it to My Space.'));
    box.appendChild(searchForm());
    var g = el('div', 'gd-grid');
    g.appendChild(card('Guided conversation', 'Start a guided conversation', 'Choose what is closest to what you are facing.', function(){ go('situations'); }));
    g.appendChild(card('Six pillars', 'Explore the six pillars', 'Begin from a big question: life, the mind, right and wrong, what is real, God, Scripture.', function(){ go('pillars'); }));
    g.appendChild(card('Reflection', 'Begin a reflection', 'Write freely in answer to one question, then keep it or let it go.', function(){ st.prompt = 0; st.refl = ''; st.savedId = null; go('reflect'); }));
    g.appendChild(card('A real person', 'Speak to someone', 'Send a private request to the team. A real person reads it and replies.', function(){ speak(null); }));
    if (aiOn) g.appendChild(card('Optional · automated', 'Ask the AI thinking partner', 'An AI, clearly labelled, that asks questions and helps you shape a plan.', openAI, 'ai'));
    box.appendChild(g);
  }

  function situations(){
    box.appendChild(badge());
    box.appendChild(heading('What is closest to what you are facing?'));
    box.appendChild(searchForm());
    DATA.pillars.forEach(function(p){
      var grp = el('div', 'gd-group');
      grp.appendChild(el('h4', null, p.name));
      var g = el('div', 'gd-grid');
      DATA.paths.filter(function(x){ return x.pillar === p.id; }).forEach(function(x){
        g.appendChild(card(null, x.title, x['for'], function(){ go('path', {path: x.id}); }));
      });
      grp.appendChild(g); box.appendChild(grp);
    });
    nav([['Back', function(){ go('home'); }]]);
  }

  function pillars(){
    box.appendChild(badge());
    box.appendChild(heading('The six pillars of Soul and Reason'));
    box.appendChild(el('p', 'gd-sub', 'Each pillar begins with a question. Choose one to see the guided paths that start there.'));
    var g = el('div', 'gd-grid');
    DATA.pillars.forEach(function(p){ g.appendChild(card(p.name, p.question, null, function(){ go('pillar', {pillar: p.id}); })); });
    box.appendChild(g);
    nav([['Back', function(){ go('home'); }]]);
  }

  function pillar(){
    var p = PILLARS[st.pillar]; if (!p){ go('pillars'); return; }
    box.appendChild(badge());
    box.appendChild(heading(p.name));
    box.appendChild(el('p', 'gd-for', p.question));
    var g = el('div', 'gd-grid');
    DATA.paths.filter(function(x){ return x.pillar === p.id; }).forEach(function(x){
      g.appendChild(card(null, x.title, x['for'], function(){ go('path', {path: x.id}); }));
    });
    box.appendChild(g);
    var more = el('p', 'gd-sub'); more.style.marginTop = '18px';
    more.appendChild(document.createTextNode('Read more in '));
    more.appendChild(link('subject-' + p.id + '.html', p.name));
    more.appendChild(document.createTextNode('.'));
    box.appendChild(more);
    nav([['Back to the pillars', function(){ go('pillars'); }]]);
  }

  // "Speak to someone": the request form lives in speak.js, the only part of the desk that sends anything (and only on Send).
  function speak(fromPath){ st.from = fromPath; go('human'); }
  function leaveHuman(){ if (st.from && PATHS[st.from]){ st.view = 'path'; st.step = 4; render(true); } else go('home'); }
  function human(){
    var x = st.from && PATHS[st.from];
    box.appendChild(el('span', 'gd-badge', 'A real person'));
    box.appendChild(heading('Speak to someone'));
    box.appendChild(el('p', null, 'Some things are better carried with another person. A member of the Soul and Reason receiving team reads every request and replies by email, subject to availability. It is not an automated system, and we cannot promise an immediate reply.'));
    box.appendChild(crisisBlock(null));
    if (window.SRSpeak){
      window.SRSpeak.mount(box, {
        path: x ? x.id : '', pathTitle: x ? x.title : '', notes: x ? notesText(x) : '',
        detect: function(t){ return window.SRCrisis ? window.SRCrisis.detectCrisis(t) : null; },
        crisis: crisisBlock,
        onBack: leaveHuman,
        onDone: function(ref){ st.ref = ref; st.view = 'sent'; render(true); }
      });
    }
    var more = el('p', 'gd-sub'); more.style.marginTop = '18px';
    more.appendChild(document.createTextNode('Prefer another way? '));
    more.appendChild(link('edifying-room.html#talk-to-a-person', 'Reach us directly')); more.appendChild(document.createTextNode(' by WhatsApp or email, or use the '));
    more.appendChild(link('edifying-room.html#edifying-room', 'Edifying Room')); more.appendChild(document.createTextNode('.'));
    box.appendChild(more);
    if (!window.SRSpeak) nav([['Back', leaveHuman]]);
  }
  function sent(){
    box.appendChild(el('span', 'gd-badge', 'A real person'));
    box.appendChild(heading('Your request has been received.'));
    box.appendChild(el('p', null, 'A member of the receiving team will read it and reply by email, subject to availability. We cannot promise a time. Your reference is:'));
    box.appendChild(el('p', 'gd-ref', st.ref || ''));
    box.appendChild(el('p', null, 'Keep this reference private. If you need support sooner, reach us directly, or contact your local emergency services if you are in danger.'));
    nav([['Back to the Clarity Desk', function(){ st.ref = null; leaveHuman(); }, 'cd-btn']]);
  }

  /* ---------- a guided path ---------- */
  function path(){
    var x = PATHS[st.path]; if (!x){ go('home'); return; }
    box.appendChild(badge());
    var pr = el('div', 'gd-progress');
    pr.appendChild(el('span', null, 'Step ' + (st.step + 1) + ' of ' + STEPS.length + ' · ' + STEPS[st.step]));
    var bar = el('span', 'gd-bar'); var fill = el('i'); fill.style.width = Math.round((st.step + 1) / STEPS.length * 100) + '%'; bar.appendChild(fill); pr.appendChild(bar);
    pr.setAttribute('role', 'status');
    box.appendChild(pr);
    if (st.crisis){ crisisStep(x); return; }
    [understand, reflect, where, scripture, next][st.step](x);
  }
  function stepNav(x, nextLabel, onNext){
    var items = [];
    if (st.step > 0) items.push(['Back', function(){ st.step--; render(true); }]);
    else items.push(['Choose another path', function(){ go(st.pillar ? 'pillar' : 'situations'); }]);
    if (onNext) items.push([nextLabel || 'Continue', onNext, 'cd-btn']);
    nav(items);
  }
  function understand(x){
    box.appendChild(heading(x.title));
    box.appendChild(el('p', 'gd-for', x['for']));
    box.appendChild(el('p', null, x.intro));
    x.explain.forEach(function(t){ box.appendChild(el('p', null, t)); });
    stepNav(x, 'Continue', function(){ st.step = 1; render(true); });
  }
  function reflect(x){
    box.appendChild(heading('A few honest questions'));
    box.appendChild(el('p', 'gd-sub', 'Write as much or as little as you like, or simply think about each one. Your answers stay on this page. They are not sent anywhere, and they disappear when you clear or leave the page, unless you choose to save them to My Space at the end.'));
    x.questions.forEach(function(q, i){
      var w = el('div', 'gd-q'); var id = 'gd-a' + i;
      var lb = el('label', null, q); lb.htmlFor = id;
      var ta = el('textarea'); ta.id = id; ta.maxLength = 1200; ta.value = st.answers[i] || '';
      ta.addEventListener('input', function(){ st.answers[i] = ta.value; });
      w.appendChild(lb); w.appendChild(ta); box.appendChild(w);
    });
    stepNav(x, 'Continue', function(){
      var hit = null;
      if (window.SRCrisis){ Object.keys(st.answers).some(function(k){ hit = window.SRCrisis.detectCrisis(st.answers[k]); return !!hit; }); }
      if (hit){ st.crisis = hit; render(true); return; }
      st.step = 2; render(true);
    });
  }
  function where(x){
    box.appendChild(heading(x.choice.prompt));
    var opts = el('div', 'gd-opts'); opts.setAttribute('role', 'group'); opts.setAttribute('aria-label', x.choice.prompt);
    var out = el('div'); out.setAttribute('aria-live', 'polite');
    x.choice.options.forEach(function(o, i){
      var b = btn('gd-opt', o.label, function(){
        st.choice = i;
        opts.querySelectorAll('.gd-opt').forEach(function(z){ z.setAttribute('aria-pressed', 'false'); });
        b.setAttribute('aria-pressed', 'true');
        showStep();
      });
      b.setAttribute('aria-pressed', st.choice === i ? 'true' : 'false');
      opts.appendChild(b);
    });
    function showStep(){
      out.textContent = '';
      if (st.choice == null) return;
      var d = el('div', 'gd-step'); d.appendChild(el('p', null, x.choice.options[st.choice].step)); d.lastChild.style.margin = '0';
      out.appendChild(d);
    }
    box.appendChild(opts); box.appendChild(out); showStep();
    stepNav(x, 'Continue', function(){ st.step = 3; render(true); });
  }
  function scripture(x){
    box.appendChild(heading('What Scripture says'));
    box.appendChild(el('p', 'gd-sub', 'From the King James Version. Read slowly, perhaps more than once.'));
    x.scriptures.forEach(function(v){
      var f = el('figure', 'gd-verse');
      var q = el('blockquote', null, v.text); q.setAttribute('translate', 'no'); q.lang = 'en';
      f.appendChild(q); f.appendChild(el('cite', null, v.ref + ' (KJV)'));
      box.appendChild(f);
    });
    stepNav(x, 'Continue', function(){ st.step = 4; render(true); });
  }
  function next(x){
    box.appendChild(heading('Your next steps'));
    if (st.choice != null){
      box.appendChild(el('h4', null, 'For where you are: ' + x.choice.options[st.choice].label));
      var d = el('div', 'gd-step'); d.appendChild(el('p', null, x.choice.options[st.choice].step)); d.lastChild.style.margin = '0'; box.appendChild(d);
    }
    box.appendChild(el('h4', null, 'This week'));
    var ul = el('ul', 'gd-list'); x.practice.forEach(function(t){ ul.appendChild(el('li', null, t)); }); box.appendChild(ul);
    if (x.resources && x.resources.length){
      box.appendChild(el('h4', null, 'Keep reading'));
      var rl = el('ul', 'gd-list');
      x.resources.forEach(function(r){ var li = el('li'); li.appendChild(link(r.href, r.label)); rl.appendChild(li); });
      box.appendChild(rl);
    }
    box.appendChild(el('h4', null, 'If you would like to talk it through'));
    var p = el('p', null, 'A real person on the team can read your request and reply. ');
    var sb = btn('gd-link', 'Speak to someone about this', function(){ speak(x.id); }); sb.style.padding = '0'; p.appendChild(sb); p.appendChild(document.createTextNode('. '));
    if (aiOn){ p.appendChild(document.createTextNode('You can also ')); var ab = btn('gd-link', 'ask the AI thinking partner', openAI); ab.style.padding = '0'; p.appendChild(ab); p.appendChild(document.createTextNode(', which is automated and clearly labelled.')); }
    box.appendChild(p);
    var status = el('p', 'gd-status'); status.setAttribute('role', 'status');
    nav([
      ['Back', function(){ st.step = 3; render(true); }],
      [st.savedId ? 'Update in My Space' : 'Save to My Space', function(){ saveNote('Clarity Desk: ' + x.title, notesText(x), status, this); }, 'cd-btn'],
      ['Copy my notes', function(){ copyText(notesText(x), status); }],
      ['Try another path', function(){ go('situations', {path: null}); }],
      ['Start over and clear', clearAll]
    ]);
    box.appendChild(status);
    box.appendChild(saveNotice());
  }

  /* ---------- safety ---------- */
  var CRISIS_TEXT = {
    self: 'What you wrote matters more than anything on this page, so the guided path can wait. If you might act on these thoughts, or you are in danger, please call your local emergency number now. If you can, tell someone near you (a family member, a friend, a pastor, a doctor) that you are not okay, and ask them to stay with you.',
    abuse: 'What you describe is serious, and it is not your fault. Your safety comes before anything else. If you are in immediate danger, call your local emergency number. If it is safe to do so, tell someone you trust, and look for a local domestic-violence, child-protection or victim-support service.',
    others: 'It sounds like you may be thinking about hurting someone. If anyone is in immediate danger, please call your local emergency number now. Step away from the person or place involved, and speak to someone you trust before you act.'
  };
  function crisisBlock(cat){
    var c = el('div', 'gd-crisis'); c.setAttribute('role', cat ? 'alert' : 'note');
    var t = el('strong', null, cat ? 'Please reach a real person now.' : 'In danger or crisis right now?');
    c.appendChild(t);
    c.appendChild(el('p', null, cat ? CRISIS_TEXT[cat] : 'Please contact your local emergency services first. Our messages are not monitored in real time.'));
    c.lastChild.style.margin = '10px 0 0';
    var res = (window.SRCrisis && window.SRCrisis.CRISIS_RESOURCES) || [];
    if (res.length){
      var ul = el('ul');
      res.forEach(function(r){ var li = el('li'); li.appendChild(el('strong', null, r.label + ': ')); li.appendChild(document.createTextNode(r.detail)); ul.appendChild(li); });
      c.appendChild(ul);
    }
    return c;
  }
  function crisisStep(x){
    box.appendChild(heading('Before anything else'));
    box.appendChild(crisisBlock(st.crisis));
    var p = el('p', null, 'When you are ready, you can '); p.style.marginTop = '16px';
    p.appendChild(link('edifying-room.html#edifying-room', 'write to a real person in the Edifying Room')); p.appendChild(document.createTextNode(' or '));
    p.appendChild(link('edifying-room.html#talk-to-a-person', 'reach the team directly')); p.appendChild(document.createTextNode('.'));
    box.appendChild(p);
    nav([['Return to the path', function(){ st.crisis = null; st.step = 2; render(true); }], ['Speak to someone', function(){ st.crisis = null; speak(x.id); }, 'cd-btn'], ['Start over and clear', clearAll]]);
  }

  /* ---------- actions ---------- */
  function nav(items){
    var n = el('div', 'gd-nav');
    items.forEach(function(it){ n.appendChild(btn(it[2] || 'cd-btn ghost', it[0], it[1])); });
    box.appendChild(n);
  }
  function meta(){
    var m = el('div', 'gd-meta');
    m.appendChild(el('span', null, 'Curated by Soul and Reason. Not AI, and not a live conversation.'));
    var r = el('span');
    var q = btn('gd-link cd-quick', 'Quick exit', quickExit); q.style.padding = '0';
    r.appendChild(q);
    if (st.view !== 'home'){ r.appendChild(document.createTextNode('  ·  ')); var h = btn('gd-link', 'Start over and clear', clearAll); h.style.padding = '0'; r.appendChild(h); }
    m.appendChild(r); box.appendChild(m);
  }
  function notesText(x){
    var L = [x.title, '', x['for'], ''];
    x.questions.forEach(function(q, i){ var a = (st.answers[i] || '').trim(); if (a){ L.push(q); L.push(a); L.push(''); } });
    if (st.choice != null){ var o = x.choice.options[st.choice]; L.push('Where I am: ' + o.label); L.push(o.step); L.push(''); }
    L.push('This week:'); x.practice.forEach(function(t){ L.push('- ' + t); }); L.push('');
    x.scriptures.forEach(function(v){ L.push(v.ref + ' (KJV): ' + v.text); }); L.push('');
    L.push('Soul and Reason Clarity Desk: curated guidance for reflection, not professional advice.');
    return L.join('\n');
  }
  function copyText(t, status){
    function done(ok){ status.textContent = ok ? 'Copied. Paste it somewhere private to keep it.' : 'Copying was blocked by your browser. Select the text below to copy it.'; if (!ok){ var pre = el('textarea'); pre.value = t; pre.readOnly = true; pre.rows = 10; pre.style.width = '100%'; pre.setAttribute('aria-label', 'Your notes'); box.insertBefore(pre, status.nextSibling); pre.select(); } }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(function(){ done(true); }, function(){ done(false); });
    else done(false);
  }
  function clearAll(){ st = fresh(); render(true); }
  function quickExit(){ clearAll(); try { window.location.replace(QUICK_EXIT_URL); } catch(e){ window.location.href = QUICK_EXIT_URL; } }

  /* ---------- begin a reflection ---------- */
  function reflection(){
    box.appendChild(el('span', 'gd-badge', 'Reflection'));
    box.appendChild(heading('Begin a reflection'));
    box.appendChild(el('p', 'gd-sub', 'Choose a question, then write for as long as you need. What you write stays on this page unless you choose to save it to My Space.'));
    var opts = el('div', 'gd-opts'); opts.setAttribute('role', 'group'); opts.setAttribute('aria-label', 'Choose a question');
    var lb = el('label', null, PROMPTS[st.prompt]); lb.htmlFor = 'gd-refl';
    PROMPTS.forEach(function(q, i){
      var b = btn('gd-opt', q, function(){
        st.prompt = i; lb.textContent = q;
        opts.querySelectorAll('.gd-opt').forEach(function(z){ z.setAttribute('aria-pressed', 'false'); });
        b.setAttribute('aria-pressed', 'true'); ta.focus();
      });
      b.setAttribute('aria-pressed', st.prompt === i ? 'true' : 'false');
      opts.appendChild(b);
    });
    box.appendChild(opts);
    var w = el('div', 'gd-q'); w.style.marginTop = '20px';
    var ta = el('textarea'); ta.id = 'gd-refl'; ta.maxLength = 5000; ta.rows = 7; ta.value = st.refl;
    ta.addEventListener('input', function(){ st.refl = ta.value; });
    w.appendChild(lb); w.appendChild(ta); box.appendChild(w);
    var status = el('p', 'gd-status'); status.setAttribute('role', 'status');
    var sugg = el('div'); sugg.setAttribute('aria-live', 'polite');
    function text(){ return (st.refl || '').trim(); }
    function guard(){
      if (!text()){ status.textContent = 'Write something first.'; ta.focus(); return false; }
      var hit = window.SRCrisis ? window.SRCrisis.detectCrisis(text()) : null;
      if (hit){ st.crisis = hit; st.back = 'reflect'; go('crisis'); return false; }
      return true;
    }
    function full(){ return PROMPTS[st.prompt] + '\n\n' + text() + '\n\nWritten at the Soul and Reason Clarity Desk.'; }
    nav([
      ['Back', function(){ go('home'); }],
      [st.savedId ? 'Update in My Space' : 'Save to My Space', function(){ if (guard()) saveNote('Reflection: ' + PROMPTS[st.prompt], full(), status, this); }, 'cd-btn'],
      ['Copy', function(){ if (guard()) copyText(full(), status); }],
      ['Suggest a guided path', function(){
        if (!guard()) return;
        sugg.textContent = '';
        var found = search(text()).paths.slice(0, 3);
        sugg.appendChild(el('h4', null, found.length ? 'Paths that may help' : 'No close match'));
        if (!found.length){ sugg.appendChild(el('p', 'gd-sub', 'Nothing matched closely. You could explore the six pillars, or speak to someone.')); return; }
        var g = el('div', 'gd-grid');
        found.forEach(function(x){ g.appendChild(card(PILLARS[x.pillar].name, x.title, x['for'], function(){ go('path', {path: x.id}); })); });
        sugg.appendChild(g);
      }],
      ['Clear', function(){ st.refl = ''; st.savedId = null; render(true); }]
    ]);
    box.appendChild(status); box.appendChild(sugg); box.appendChild(saveNotice());
  }

  /* ---------- save to My Space (only when the visitor presses the button) ---------- */
  function signedIn(){ try { return !!(window.SRMember && window.SRMember.status().signedIn); } catch (e) { return false; } }
  function saveNotice(){
    var p = el('p', 'gd-private');
    p.appendChild(document.createTextNode('Saving keeps it with your other reflections in '));
    p.appendChild(link('space.html#sp-reflect', 'My Space'));
    p.appendChild(document.createTextNode(signedIn() ? ', on this device and in your account. ' : ', on this device only. '));
    p.appendChild(document.createTextNode('You can edit, export or delete it there at any time.'));
    return p;
  }
  function saveNote(title, txt, status, button){
    var S = window.SRStore;
    if (!S || !S.usable()){ status.textContent = 'Could not save: your browser is blocking storage on this site. Use Copy instead.'; return; }
    var d = S.get(), now = Date.now(), found = false;
    if (st.savedId) d.notes.forEach(function(n){ if (n.id === st.savedId){ n.title = title.slice(0, 120); n.txt = txt; n.u = now; found = true; } });
    if (!found){ st.savedId = now.toString(36) + Math.random().toString(36).slice(2, 7); d.notes.unshift({ id: st.savedId, title: title.slice(0, 120), txt: txt.slice(0, 20000), t: now, u: now }); }
    if (!S.put()){ status.textContent = 'Could not save: your browser is blocking storage on this site. Use Copy instead.'; return; }
    status.textContent = (found ? 'Updated in My Space' : 'Saved to My Space') + (signedIn() ? '. It will sync to your account shortly.' : ', on this device.');
    if (button) button.textContent = 'Update in My Space';
  }

  /* ---------- search: paths and further reading, all on this page ---------- */
  var STOP = ' a an and are am as at be but by can cant could do does dont for from get got has have how i im is it its just me my no not of on or so that the their them they this to too was we what when where which who why will with you your about feel feeling really very want need help ';
  var SYN = { anxious:'worry overwhelm settle', anxiety:'worry overwhelm settle', stress:'overwhelm settle tasks', stressed:'overwhelm settle tasks', worried:'worry', worry:'worries', panic:'settle worry', grief:'grieving ended season', grieving:'ended season', loss:'grieving ended season', died:'grieving ended', job:'decision purpose calling', career:'decision purpose calling', work:'decision purpose', marriage:'relationship strained', husband:'relationship', wife:'relationship', family:'relationship', friend:'relationship', friendship:'relationship', angry:'anger hurt react', anger:'hurt react', forgive:'forgiveness hurt', forgiveness:'hurt', betrayed:'hurt', tired:'weary empty', exhausted:'weary tired', burnout:'weary tired', lonely:'alone far forgotten', alone:'far forgotten', doubt:'believe doubts unseen', doubts:'believe unseen', faith:'believe god', pray:'prayer god far', prayer:'god far', identity:'who', confused:'decision circles', choice:'decision choose', choose:'decision', decide:'decision', purpose:'life', meaning:'meaningful real', pressure:'crowd conscience', temptation:'right integrity', guilt:'wrong', waiting:'season wait', change:'season', old:'time years', age:'time years', death:'time afraid', calling:'god obey', obey:'calling', bible:'scripture', suffering:'pain painful why', pain:'painful suffering' };
  var INDEX = DATA.paths.map(function(x){
    var pl = PILLARS[x.pillar] || {};
    return { x: x, title: x.title.toLowerCase(), lead: (x['for'] + ' ' + pl.name + ' ' + pl.question).toLowerCase(),
      body: [x.intro].concat(x.explain, x.questions, x.practice, x.choice.options.map(function(o){ return o.label + ' ' + o.step; }), x.scriptures.map(function(v){ return v.ref; })).join(' ').toLowerCase() };
  });
  function words(q){
    return String(q || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').split(' ').filter(function(w){ return w.length > 1 && STOP.indexOf(' ' + w + ' ') < 0; }).slice(0, 40);
  }
  function hit(text, w){
    if (text.indexOf(w) >= 0) return true;
    return w.length > 4 && text.indexOf(w.slice(0, -1)) >= 0; // "worries"/"worried" ~ "worrie"/"worri"
  }
  function search(q){
    var terms = [];
    words(q).forEach(function(w){ terms.push([w, 1]); (SYN[w] || '').split(' ').forEach(function(s){ if (s) terms.push([s, 0.6]); }); });
    var paths = [];
    if (terms.length) INDEX.forEach(function(it){
      var score = 0;
      terms.forEach(function(t){ var w = t[0], k = t[1]; if (hit(it.title, w)) score += 6 * k; if (hit(it.lead, w)) score += 3 * k; if (hit(it.body, w)) score += 1 * k; });
      if (score >= 1) paths.push({ x: it.x, score: score });
    });
    paths.sort(function(a, b){ return b.score - a.score; });
    if (paths.length) { var floor = paths[0].score * 0.3; paths = paths.filter(function(p){ return p.score >= floor; }); }
    var seen = {}, reading = [];
    words(q).forEach(function(w){ DATA.paths.forEach(function(x){ (x.resources || []).forEach(function(r){ if (!seen[r.href] && hit(r.label.toLowerCase(), w)){ seen[r.href] = 1; reading.push(r); } }); }); });
    return { paths: paths.map(function(p){ return p.x; }), reading: reading.slice(0, 6) };
  }
  function searchForm(){
    var f = el('form', 'gd-search'); f.setAttribute('role', 'search');
    var lb = el('label', 'sr-only', 'Search the guided paths'); lb.htmlFor = 'gd-q-in';
    var i = el('input'); i.type = 'search'; i.id = 'gd-q-in'; i.maxLength = 200; i.placeholder = 'Search, for example: worry, grief, a hard choice'; i.value = st.q; i.autocomplete = 'off';
    var b = el('button', 'cd-btn ghost', 'Search'); b.type = 'submit';
    f.appendChild(lb); f.appendChild(i); f.appendChild(b);
    f.addEventListener('submit', function(e){
      e.preventDefault();
      var q = i.value.trim(); if (!q){ i.focus(); return; }
      st.q = q;
      var c = window.SRCrisis ? window.SRCrisis.detectCrisis(q) : null;
      if (c){ st.crisis = c; st.back = 'home'; go('crisis'); return; }
      go('search');
    });
    return f;
  }
  function results(){
    var r = search(st.q);
    box.appendChild(badge());
    box.appendChild(heading('Search results'));
    box.appendChild(searchForm());
    var n = el('p', 'gd-sub'); n.setAttribute('role', 'status');
    n.textContent = r.paths.length ? (r.paths.length === 1 ? '1 guided path matches.' : r.paths.length + ' guided paths match.') : 'No guided path matches “' + st.q + '” yet.';
    box.appendChild(n);
    if (r.paths.length){
      var g = el('div', 'gd-grid');
      r.paths.slice(0, 8).forEach(function(x){ g.appendChild(card(PILLARS[x.pillar].name, x.title, x['for'], function(){ go('path', {path: x.id}); })); });
      box.appendChild(g);
    } else {
      var p = el('p', null, 'Try different words, ');
      var a = btn('gd-link', 'explore the six pillars', function(){ go('pillars'); }); a.style.padding = '0'; p.appendChild(a);
      p.appendChild(document.createTextNode(', '));
      var b = btn('gd-link', 'begin a reflection', function(){ st.prompt = 0; st.refl = ''; st.savedId = null; go('reflect'); }); b.style.padding = '0'; p.appendChild(b);
      p.appendChild(document.createTextNode(', or '));
      var c = btn('gd-link', 'speak to someone', function(){ go('human'); }); c.style.padding = '0'; p.appendChild(c);
      p.appendChild(document.createTextNode('.'));
      box.appendChild(p);
    }
    if (r.reading.length){
      box.appendChild(el('h4', null, 'Further reading on the site'));
      var ul = el('ul', 'gd-list'); r.reading.forEach(function(x){ var li = el('li'); li.appendChild(link(x.href, x.label)); ul.appendChild(li); }); box.appendChild(ul);
    }
    nav([['Back', function(){ go('home'); }]]);
  }
  function crisisView(){
    box.appendChild(heading('Before anything else'));
    box.appendChild(crisisBlock(st.crisis));
    var p = el('p', null, 'When you are ready, you can '); p.style.marginTop = '16px';
    p.appendChild(link('edifying-room.html#edifying-room', 'write to a real person in the Edifying Room')); p.appendChild(document.createTextNode(' or '));
    p.appendChild(link('edifying-room.html#talk-to-a-person', 'reach the team directly')); p.appendChild(document.createTextNode('.'));
    box.appendChild(p);
    nav([['Go back', function(){ st.crisis = null; go(st.back || 'home'); }], ['Speak to someone', function(){ st.crisis = null; speak(null); }, 'cd-btn'], ['Start over and clear', clearAll]]);
  }

  /* ---------- the optional AI ---------- */
  function openAI(){
    if (!aiOn || !aiBox) return;
    box.hidden = true; aiBox.hidden = false;
    var b = document.getElementById('cd-ai-back'); if (b) b.focus();
  }
  var back = document.getElementById('cd-ai-back');
  if (back) back.addEventListener('click', function(){ if (aiBox) aiBox.hidden = true; box.hidden = false; render(true); });
  root.addEventListener('cd:open-path', function(e){ var id = e && e.detail && e.detail.path; if (!PATHS[id]) return; if (aiBox) aiBox.hidden = true; box.hidden = false; go('path', {path:id}); });
  root.addEventListener('cd:open-ai', openAI);   // the workspace's "Ways to begin" questions (rooms.js)
  root.addEventListener('cd:ai', function(e){
    var on = !!(e && e.detail && e.detail.enabled);
    if (on === aiOn) return;
    aiOn = on;
    if (!on && aiBox){ aiBox.hidden = true; box.hidden = false; }
    if (st.view === 'home' || (st.view === 'path' && st.step === 4)) render(false);
  });

  render(false);
})();
