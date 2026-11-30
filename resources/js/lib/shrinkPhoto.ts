const LONGEST = 2200;

/**
 * Redraw a photo no larger than a background needs. A phone's photo is many
 * megabytes, and redrawing it also leaves behind where and when it was taken.
 */
export async function shrinkPhoto(file: File): Promise<Blob> {
    const url = URL.createObjectURL(file);

    try {
        const image = new Image();
        image.src = url;
        await image.decode();

        const scale = Math.min(1, LONGEST / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(image.naturalWidth * scale);
        canvas.height = Math.round(image.naturalHeight * scale);
        canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);

        return await new Promise((resolve, reject) =>
            canvas.toBlob(
                (blob) => (blob ? resolve(blob) : reject(new Error('The photo couldn’t be read.'))),
                'image/jpeg',
                0.82,
            ),
        );
    } finally {
        URL.revokeObjectURL(url);
    }
}
