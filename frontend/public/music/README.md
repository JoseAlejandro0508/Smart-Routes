# Música de fondo

El reproductor de la app lee esta lista en tiempo de ejecución: puedes cambiar las
canciones sin tocar código, solo editando `playlist.json` (o apuntando
`VITE_MUSIC_PLAYLIST_URL` a otra lista pública en la nube).

## Formato

```json
{
  "tracks": [
    {
      "title": "Nombre de la canción",
      "artist": "Artista",
      "src": "https://tu-nube.example.com/cancion.mp3"
    }
  ]
}
```

`src` debe ser una URL **pública y directa** al archivo de audio (MP3/OGG), accesible
por CORS desde el navegador.

## Dónde alojar la música (gratis)

- **Cloudinary** (https://cloudinary.com): sube el MP3 y copia la URL de entrega.
- **Internet Archive** (https://archive.org): sube el audio a un ítem público.
- **GitHub Releases / S3 / R2**: cualquier URL pública sirve.

## Sobre la banda sonora de Iron Man

La música de la película (AC/DC, Black Sabbath, Ramin Djawadi…) tiene copyright:
no se puede incluir en el repo ni redistribuir. Si tienes el archivo, súbelo a tu
nube personal y pega la URL aquí. Como alternativa libre puedes usar música con
licencia Creative Commons (por ejemplo, de https://freemusicarchive.org).
