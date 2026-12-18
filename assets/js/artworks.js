/* The artworks. Add, remove or reorder entries here and the landing page,
   gallery, viewer and inquiry form all follow.
   Images live in /img and are referenced by id (img/<id>.jpg).
   w, h   pixel size of the web image
   word   one word from the artist statement shown over the painting on the landing page
   phrase the statement line shown with that word (keep it verbatim)
   tint   accent color used with that painting
   bgp    slow pan and zoom: [startX, startY, startZoom, endX, endY, endZoom]
          (X and Y are 0-1 points in the image, zoom 1 = fills the screen) */
window.ART=[
 {id:"getting-jiggy",w:640,h:630,title:"Getting Jiggy with It",size:"20 by 20 inches",medium:"Multi-media acrylic collage",price:"$500",
  word:"Dance",phrase:"Creating becomes a dance, an action, an expression using mind, soul, and body.",tint:"#ffb3cc",
  bgp:[.22,.3,1.0,.74,.72,1.55],
  alt:"Pink, blush and deep green torn-paper collage with drawn flowers and black and white stamped borders"},
 {id:"sarasavanam",w:391,h:640,title:"Sarasavanam",size:"30 by 48 inches",medium:"Multi-media acrylic collage",price:"$750",
  word:"Creation",phrase:"Electronic pulses hold creation together and build up patterns.",tint:"#7fe0d8",
  bgp:[.4,.08,1.0,.62,.92,1.3],
  alt:"Teal, olive and crimson collage with black ink vines and white seed pods"},
 {id:"let-the-earth-sprout",w:466,h:640,title:"Let the Earth Sprout Vegetation",size:"36 by 48 inches",medium:"Multi-media acrylic collage",price:"$1000",
  word:"Rhythms",phrase:"My eye and mind perceive the patterns, rhythms and structures of visible and invisible reality.",tint:"#d9e27a",
  bgp:[.6,.9,1.05,.4,.1,1.4],
  alt:"Pale green, yellow and violet collage with a dark vine drawn across stenciled patterns"},
 {id:"spiral-in-spiral-out",w:612,h:640,title:"Spiral In, Spiral Out",size:"24 by 24 inches",medium:"Multi-media acrylic collage",price:"$500",
  word:"Structures",phrase:"That relationship can be expressed as a mathematical relationship.",tint:"#ff9a6c",
  bgp:[.72,.25,1.55,.3,.75,1.0],
  alt:"Red, magenta and orange collage layered with geometric diagrams and black and white patterned paper"},
 {id:"fecundity",w:503,h:640,title:"Fecundity",size:"36 by 48 inches",medium:"Acrylic",price:"$1000",
  word:"Beautiful",phrase:"To communicate and celebrate in a small way all that is true and beautiful.",tint:"#a6dccf",
  bgp:[.25,.75,1.4,.75,.25,1.0],
  alt:"Teal, olive and plum painted garden of leaves, seed pods and a pale pond"},
 {id:"dionysus-garden",w:1004,h:1500,title:"Dionysus\u2019 Garden",size:"24 by 36 inches",medium:"Multi-media acrylic collage",price:"$750",
  word:"Patterns",phrase:"I see, touch and hold these patterns.",tint:"#f2d06c",
  bgp:[.5,.1,1.0,.42,.9,1.5],
  alt:"Crimson, chartreuse and gold collage with Greek key patterns inside a white dotted border on black"}
];
