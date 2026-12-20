
let profile = "";
let selected = null;
let rating = 0;
let dark = false;

const movies = [
  {
    title: "Big Buck Bunny",
    year: "2008",
    type: "Film",
    poster: "https://image.tmdb.org/t/p/w500/8W0DA5MGICJ6K6z6q4p0xw.jpg",
    video: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    description: "Un lapin géant profite d'une journée dans la nature."
  },
  {
    title: "Dune : Deuxième partie",
    year: "2024",
    type: "Film",
    poster: "https://image.tmdb.org/t/p/w500/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg",
    description: "Une aventure épique sur la planète Arrakis."
  },
  {
    title: "Spider-Man: No Way Home",
    year: "2021",
    type: "Film",
    poster: "https://image.tmdb.org/t/p/w500/1g0dhYtq4irTY1GPXvft6k4YLjm.jpg",
    description: "Peter Parker affronte les conséquences de son identité révélée."
  }
];

const series = [
  {
    title: "Stranger Things",
    year: "2016",
    type: "Série",
    poster: "https://image.tmdb.org/t/p/w500/x2LSRK2Cm7MZhjluni1msVJ3wDF.jpg",
    description: "Des événements étranges bouleversent une petite ville."
  },
  {
    title: "Mercredi",
    year: "2022",
    type: "Série",
    poster: "https://image.tmdb.org/t/p/w500/9PFonBhy4cQy7Jz20NpMygczOkv.jpg",
    description: "Mercredi Addams enquête dans son école."
  }
];

function chooseProfile(name) {
  profile = name;
  document.getElementById("profileGate").classList.add("hidden");
  document.getElementById("app").classList.remove("hidden");
  document.getElementById("profileName").textContent = name;
  render();
}

function changeProfile() {
  document.getElementById("settings").close();
  document.getElementById("app").classList.add("hidden");
  document.getElementById("profileGate").classList.remove("hidden");
}

function showPage(name) {
  document.querySelectorAll(".page").forEach(p => p.classList.add("hidden"));
  document.getElementById(name).classList.remove("hidden");
}

function card(item) {
  const div = document.createElement("div");
  div.className = "movie";
  div.innerHTML = `
    <img src="${item.poster}" alt="${item.title}">
    <h3>${item.title}</h3>
    <small>${item.year}</small>
  `;
  div.onclick = () => openDetails(item);
  return div;
}

function render() {
  const all = [...movies, ...series];
  document.getElementById("homeMovies").innerHTML = "";
  document.getElementById("homeSeries").innerHTML = "";
  document.getElementById("movieList").innerHTML = "";
  document.getElementById("seriesList").innerHTML = "";
  document.getElementById("continueList").innerHTML = "";

  movies.forEach(item => {
    document.getElementById("homeMovies").appendChild(card(item));
    document.getElementById("movieList").appendChild(card(item));
  });

  series.forEach(item => {
    document.getElementById("homeSeries").appendChild(card(item));
    document.getElementById("seriesList").appendChild(card(item));
  });

  document.getElementById("continueList").appendChild(card(movies[0]));
}

function openMovie(title) {
  const item = movies.find(m => m.title === title) || {
    title,
    type: "Film",
    description: "La fiche du film sera disponible dans le catalogue."
  };
  openDetails(item);
}

function openDetails(item) {
  selected = item;
  rating = 0;
  document.getElementById("detailTitle").textContent = item.title;
  document.getElementById("detailDescription").textContent = item.description || "";
  document.getElementById("detailMeta").textContent = `${item.year || ""} · ${item.type || ""}`;
  document.getElementById("aboutText").classList.add("hidden");
  document.getElementById("aboutText").textContent =
    `Titre : ${item.title}\nAnnée : ${item.year || "Non renseignée"}\nInformations complémentaires à connecter à TMDB.`;
  document.getElementById("rating").textContent = "☆ ☆ ☆ ☆ ☆";
  document.getElementById("details").showModal();
}

function closeDetails() {
  document.getElementById("details").close();
}

function showAbout() {
  document.getElementById("aboutText").classList.toggle("hidden");
}

function publishRating() {
  if (!rating) {
    alert("Choisis d'abord une note.");
    return;
  }
  alert(`Ta note : ${rating}/5`);
}

document.getElementById("rating").onclick = () => {
  rating = rating >= 5 ? 1 : rating + 1;
  document.getElementById("rating").textContent =
    "★ ".repeat(rating) + "☆ ".repeat(5 - rating);
};

function watchSelected() {
  if (!selected) return;

  const item = selected;
  closeDetails();

  const win = window.open("", "_blank");
  if (!win) {
    alert("Autorise les fenêtres pop-up pour ouvrir le lecteur.");
    return;
  }

  const safeTitle = item.title.replace(/[<>&"]/g, "");
  const video = item.video || "";

  win.document.write(`
    <!DOCTYPE html>
    <html lang="fr">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>${safeTitle}</title>
      <style>
        body {
          margin: 0;
          background: #050505;
          color: white;
          font-family: Arial;
          min-height: 100vh;
          display: flex;
          flex-direction: column;
        }
        header { padding: 20px; }
        button {
          background: #292929;
          color: white;
          padding: 12px 18px;
          border: 0;
          border-radius: 8px;
        }
        main {
          flex: 1;
          display: grid;
          place-items: center;
          padding: 15px;
        }
        video {
          width: 100%;
          max-width: 1100px;
          max-height: 75vh;
          background: black;
        }
        .message {
          max-width: 450px;
          text-align: center;
          line-height: 1.6;
          color: #bbb;
        }
      </style>
    </head>
    <body>
      <header>
        <button onclick="window.close()">← Retour</button>
        <h2>${safeTitle}</h2>
      </header>
      <main>
        ${
          video
            ? `<video controls autoplay playsinline>
                 <source src="${video}" type="video/mp4">
               </video>`
            : `<div class="message">
                 <h2>${safeTitle}</h2>
                 <p>Aucune vidéo autorisée n'est encore reliée à ce titre.</p>
               </div>`
        }
      </main>
    </body>
    </html>
  `);

  win.document.close();
}

function openSettings() {
  document.getElementById("settings").showModal();
}

function closeSettings() {
  document.getElementById("settings").close();
}

function toggleTheme() {
  dark = !dark;
  document.body.classList.toggle("dark", dark);
}
