"use client";

import Image from "next/image";
import Link from "next/link";
import PackageEditorTabs from "@/components/admin/PackageEditorTabs";
import { ContinueToNextSection } from "@/components/admin/PackageNextSection";
import {
    useEffect,
    useRef,
    useState,
} from "react";

import {
    ArrowDown,
    ArrowLeft,
    ArrowUp,
    GripVertical,
    ImagePlus,
    RefreshCw,
    Star,
    Trash2,
} from "lucide-react";

import { useAdmin } from "@/components/admin/AdminContext";
import { MAX_IMAGE_UPLOAD_BYTES, MAX_IMAGE_UPLOAD_MIB } from "@/lib/image-upload";

import type {
    AdminPackageList,
} from "@/types/admin-package";

import type {
    PackageGallery,
    PackageGalleryImage,
} from "@/types/package-gallery";


type AdminPackage = AdminPackageList["items"][number];

const ALLOWED_TYPES = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
]);

const BUTTON_CLASS =
    "inline-flex items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";

const ICON_BUTTON_CLASS =
    "inline-flex size-8 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-30";


class GalleryRequestError extends Error {
    constructor(
        message: string,
        public readonly status: number
    ) {
        super(message);
    }
}


async function requestGallery<T>(
    url: string,
    options: RequestInit = {}
): Promise<T> {
    const response = await fetch(url, {
        ...options,
        cache: "no-store",
    });

    if (response.status === 401) {
        window.location.replace("/admin/login");

        throw new GalleryRequestError(
            "Your session has expired.",
            401
        );
    }

    if (!response.ok) {
        const data = await response
            .json()
            .catch(() => null);

        throw new GalleryRequestError(
            typeof data?.detail === "string"
                ? data.detail
                : "Gallery request failed.",
            response.status
        );
    }

    if (response.status === 204) {
        return undefined as T;
    }

    return (await response.json()) as T;
}


function formatFileSize(bytes: number) {
    if (bytes < 1024 * 1024) {
        return `${Math.round(bytes / 1024)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}


export default function PackageGalleryClient({
    packageId,
}: {
    packageId: string;
}) {
    const staff = useAdmin();

    const canRead =
        staff.permissions.includes("packages.read");

    const hasUpdatePermission =
        staff.permissions.includes("packages.update");

    const [pkg, setPkg] =
        useState<AdminPackage | null>(null);

    const [gallery, setGallery] =
        useState<PackageGallery | null>(null);

    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState("");
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [dragOver, setDragOver] = useState(false);

    const [altEdits, setAltEdits] =
        useState<Record<string, string>>({});

    const inputRef = useRef<HTMLInputElement>(null);
    const operationRef = useRef(false);
    const draggedImage = useRef<string | null>(null);

    const packageEndpoint =
        `/api/admin/packages/${encodeURIComponent(packageId)}`;

    const galleryEndpoint =
        `${packageEndpoint}/gallery`;

    const pageEndpoint =
        `/admin/packages/${encodeURIComponent(packageId)}`;

    const canEdit =
        canRead &&
        hasUpdatePermission &&
        pkg?.status === "draft";

    const items = gallery?.items ?? [];

    const maxImages = gallery?.max_images ?? 20;

    const remainingSlots = Math.max(
        0,
        maxImages - items.length
    );

    const isBusy = Boolean(busy);

    useEffect(() => {
        if (!canRead) return;

        const controller = new AbortController();

        async function load() {
            try {
                const [packageData, galleryData] =
                    await Promise.all([
                        requestGallery<AdminPackage>(
                            packageEndpoint,
                            { signal: controller.signal }
                        ),
                        requestGallery<PackageGallery>(
                            galleryEndpoint,
                            { signal: controller.signal }
                        ),
                    ]);

                if (controller.signal.aborted) return;

                setPkg(packageData);
                setGallery(galleryData);
                setError("");
            } catch (cause) {
                if (!controller.signal.aborted) {
                    setError(
                        cause instanceof Error
                            ? cause.message
                            : "Unable to load gallery."
                    );
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        void load();

        return () => controller.abort();
    }, [
        canRead,
        packageEndpoint,
        galleryEndpoint,
    ]);

    async function refreshGallery() {
        const result =
            await requestGallery<PackageGallery>(
                galleryEndpoint
            );

        setGallery(result);
    }

    async function runOperation(
        label: string,
        operation: () => Promise<void>
    ) {
        if (operationRef.current) return;

        operationRef.current = true;

        setBusy(label);
        setError("");
        setSuccess("");

        try {
            await operation();
        } catch (cause) {
            setError(
                cause instanceof Error
                    ? cause.message
                    : "Gallery operation failed."
            );

            // Refresh so an uncertain response doesn't
            // leave the gallery displaying stale data.
            try {
                await refreshGallery();
            } catch {
                // Preserve the original error message.
            }
        } finally {
            operationRef.current = false;

            setBusy("");
        }
    }

    async function uploadFiles(files: File[]) {
        if (
            !canEdit ||
            operationRef.current ||
            files.length === 0
        ) {
            return;
        }

        if (remainingSlots === 0) {
            setError("The package gallery is full.");
            return;
        }

        await runOperation(
            "Preparing images...",
            async () => {
                const problems: string[] = [];

                let uploaded = 0;
                let attempted = 0;

                for (const file of files) {
                    if (uploaded >= remainingSlots) {
                        problems.push(
                            "Gallery limit reached. Remaining images were not uploaded."
                        );

                        break;
                    }

                    if (
                        file.type &&
                        !ALLOWED_TYPES.has(file.type)
                    ) {
                        problems.push(
                            `${file.name}: unsupported format.`
                        );

                        continue;
                    }

                    if (
                        file.size === 0 ||
                        file.size > MAX_IMAGE_UPLOAD_BYTES
                    ) {
                        problems.push(
                            `${file.name}: invalid file size or exceeds ${MAX_IMAGE_UPLOAD_MIB} MiB.`
                        );

                        continue;
                    }

                    attempted += 1;

                    setBusy(
                        `Uploading ${uploaded + 1} — ${file.name}`
                    );

                    try {
                        await requestGallery<PackageGalleryImage>(
                            galleryEndpoint,
                            {
                                method: "POST",
                                headers: {
                                    "Content-Type":
                                        file.type ||
                                        "application/octet-stream",
                                },
                                body: file,
                            }
                        );

                        uploaded += 1;
                    } catch (cause) {
                        problems.push(
                            `${file.name}: ${cause instanceof Error
                                ? cause.message
                                : "Upload failed."
                            }`
                        );

                        // Continue only for confirmed file
                        // validation failures.
                        if (
                            !(cause instanceof GalleryRequestError) ||
                            ![413, 415, 422].includes(cause.status)
                        ) {
                            problems.push(
                                "Upload queue stopped. Check the gallery before retrying."
                            );

                            break;
                        }
                    }
                }

                if (attempted > 0) {
                    await refreshGallery();
                }

                if (uploaded > 0) {
                    setSuccess(
                        `${uploaded} image${uploaded === 1 ? "" : "s"} uploaded successfully.`
                    );
                }

                if (problems.length > 0) {
                    setError(problems.join("\n"));
                }
            }
        );
    }

    async function moveImage(
        imageId: string,
        targetIndex: number
    ) {
        if (!canEdit || operationRef.current) return;

        const order = items.map((image) => image.id);

        const fromIndex = order.indexOf(imageId);

        if (
            fromIndex === -1 ||
            targetIndex < 0 ||
            targetIndex >= order.length ||
            fromIndex === targetIndex
        ) {
            return;
        }

        order.splice(fromIndex, 1);
        order.splice(targetIndex, 0, imageId);

        await runOperation(
            "Saving image order...",
            async () => {
                const result =
                    await requestGallery<PackageGallery>(
                        `${galleryEndpoint}/order`,
                        {
                            method: "PUT",
                            headers: {
                                "Content-Type": "application/json",
                            },
                            body: JSON.stringify({
                                image_ids: order,
                            }),
                        }
                    );

                setGallery(result);
                setSuccess("Gallery order saved.");
            }
        );
    }

    async function saveAltText(
        image: PackageGalleryImage
    ) {
        if (!canEdit || operationRef.current) return;

        const altText = (
            altEdits[image.id] ?? image.alt_text
        ).trim();

        await runOperation(
            "Saving alternative text...",
            async () => {
                const updated =
                    await requestGallery<PackageGalleryImage>(
                        `${galleryEndpoint}/${image.id}`,
                        {
                            method: "PATCH",
                            headers: {
                                "Content-Type": "application/json",
                            },
                            body: JSON.stringify({
                                alt_text: altText,
                            }),
                        }
                    );

                setGallery((previous) =>
                    previous
                        ? {
                            ...previous,
                            items: previous.items.map((item) =>
                                item.id === updated.id
                                    ? updated
                                    : item
                            ),
                        }
                        : previous
                );

                setAltEdits((previous) => ({
                    ...previous,
                    [image.id]: updated.alt_text,
                }));

                setSuccess(
                    "Alternative text saved."
                );
            }
        );
    }

    async function removeImage(
        image: PackageGalleryImage
    ) {
        if (!canEdit || operationRef.current) return;

        const confirmed = window.confirm(
            "Remove this image from the package gallery?"
        );

        if (!confirmed) return;

        await runOperation(
            "Removing image...",
            async () => {
                await requestGallery<void>(
                    `${galleryEndpoint}/${image.id}`,
                    {
                        method: "DELETE",
                    }
                );

                await refreshGallery();

                setSuccess(
                    "Image removed successfully."
                );
            }
        );
    }

    if (!canRead) {
        return (
            <main className="p-8">
                <p role="alert" className="text-red-700">
                    You do not have permission to view packages.
                </p>

                <Link
                    href="/admin/packages"
                    className="mt-4 inline-block text-sm text-sky-800 underline"
                >
                    Return to packages
                </Link>
            </main>
        );
    }

    if (loading) {
        return (
            <main className="p-8 text-sm text-slate-500">
                Loading gallery...
            </main>
        );
    }

    if (!pkg || !gallery) {
        return (
            <main className="space-y-4 p-8">
                <p role="alert" className="text-red-700">
                    {error || "Unable to load gallery."}
                </p>

                <Link
                    href="/admin/packages"
                    className="text-sm text-sky-800 underline"
                >
                    Return to packages
                </Link>
            </main>
        );
    }

    return (
        <main className="package-editor mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-7 lg:px-9 lg:py-8">
            <Link
                href="/admin/packages"
                className="mb-6 inline-flex items-center gap-2 text-sm text-slate-500 hover:text-sky-800"
            >
                <ArrowLeft size={16} />
                Packages
            </Link>

            <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-[28px]">
                        Package gallery
                    </h1>

                    <p className="mt-1 text-sm text-slate-500">
                        {pkg.title}
                    </p>
                </div>

                <div className="flex items-center gap-3">
                    <span className="rounded-md bg-slate-100 px-3 py-1.5 text-xs font-medium capitalize text-slate-600">
                        {pkg.status}
                    </span>

                    <Link
                        href={`${pageEndpoint}/preview`}
                        className={BUTTON_CLASS}
                    >
                        Preview package
                    </Link>
                </div>
            </header>

            <PackageEditorTabs
                packageId={packageId}
                active="gallery"
                canEdit={canEdit}
            />

            <div className="mb-5 flex items-center justify-between gap-3">
                <div>
                    <h2 className="font-semibold text-slate-900">
                        Gallery images
                    </h2>

                    <p className="mt-1 text-xs text-slate-500">
                        {items.length} of {maxImages} images
                    </p>
                </div>

                <button
                    type="button"
                    disabled={isBusy}
                    className={BUTTON_CLASS}
                    onClick={() =>
                        void runOperation(
                            "Refreshing gallery...",
                            refreshGallery
                        )
                    }
                >
                    <RefreshCw size={15} />
                    Refresh
                </button>
            </div>

            {!canEdit && (
                <div className="mb-5 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                    This package gallery is read-only.
                </div>
            )}

            {canEdit && (
                <section
                    aria-label="Upload images"
                    onDragOver={(event) => {
                        if (
                            !isBusy &&
                            remainingSlots > 0 &&
                            event.dataTransfer.types.includes("Files")
                        ) {
                            event.preventDefault();
                            setDragOver(true);
                        }
                    }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={(event) => {
                        event.preventDefault();
                        setDragOver(false);

                        void uploadFiles(
                            Array.from(event.dataTransfer.files)
                        );
                    }}
                    className={`mb-6 flex flex-col items-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition ${dragOver
                        ? "border-sky-600 bg-sky-50"
                        : "border-slate-200 bg-white"
                        }`}
                >
                    <div className="mb-4 rounded-xl bg-slate-100 p-3 text-slate-500">
                        <ImagePlus size={26} />
                    </div>

                    <h3 className="font-medium text-slate-800">
                        Drag and drop your photographs
                    </h3>

                    <p className="mt-1 text-sm text-slate-500">
                        JPG, PNG or WebP · Up to {MAX_IMAGE_UPLOAD_MIB} MiB each
                    </p>

                    <p className="mt-1 text-xs text-slate-400">
                        Images are automatically optimized.
                    </p>

                    <input
                        ref={inputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        hidden
                        disabled={isBusy || remainingSlots === 0}
                        onChange={(event) => {
                            const files = Array.from(
                                event.target.files ?? []
                            );

                            event.target.value = "";

                            void uploadFiles(files);
                        }}
                    />

                    <button
                        type="button"
                        disabled={isBusy || remainingSlots === 0}
                        onClick={() => inputRef.current?.click()}
                        className="mt-5 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50"
                    >
                        Select images
                    </button>

                    {remainingSlots === 0 && (
                        <p className="mt-3 text-sm text-amber-700">
                            Gallery limit reached.
                        </p>
                    )}
                </section>
            )}

            <div aria-live="polite">
                {busy && (
                    <div className="mb-4 flex items-center gap-3 rounded-md bg-sky-50 p-3 text-sm text-sky-800">
                        <RefreshCw
                            size={16}
                            className="shrink-0 animate-spin"
                        />
                        <span className="break-all">
                            {busy}
                        </span>
                    </div>
                )}

                {success && (
                    <p className="mb-4 rounded-md bg-green-50 p-3 text-sm text-green-700">
                        {success}
                    </p>
                )}
            </div>

            {error && (
                <p
                    role="alert"
                    className="mb-4 whitespace-pre-line rounded-md bg-red-50 p-3 text-sm text-red-700"
                >
                    {error}
                </p>
            )}

            {items.length === 0 ? (
                <div className="rounded-lg border border-slate-200 bg-white p-10 text-center">
                    <p className="font-medium text-slate-700">
                        No gallery images yet
                    </p>

                    <p className="mt-1 text-sm text-slate-500">
                        {canEdit
                            ? "Upload your first image to set the package cover."
                            : "This package does not contain gallery images."}
                    </p>
                </div>
            ) : (
                <>
                    <div className="mb-5 flex items-center gap-2 text-xs text-slate-500">
                        <Star size={14} />
                        The first image is used as the cover.
                    </div>

                    <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                        {items.map((image, index) => {
                            const altText =
                                altEdits[image.id] ??
                                image.alt_text;

                            const imageUrl =
                                `${galleryEndpoint}/${image.id}/file`;

                            return (
                                <article
                                    key={image.id}
                                    onDragOver={(event) => {
                                        if (
                                            canEdit &&
                                            !isBusy &&
                                            draggedImage.current
                                        ) {
                                            event.preventDefault();
                                        }
                                    }}
                                    onDrop={(event) => {
                                        event.preventDefault();

                                        const id =
                                            draggedImage.current;

                                        draggedImage.current = null;

                                        if (id) {
                                            void moveImage(id, index);
                                        }
                                    }}
                                    className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                                >
                                    <div className="relative aspect-[16/10] overflow-hidden bg-slate-100">
                                        <Image
                                            src={imageUrl}
                                            alt={
                                                image.alt_text ||
                                                `Gallery image ${index + 1}`
                                            }
                                            width={image.width}
                                            height={image.height}
                                            unoptimized
                                            className="h-full w-full object-cover"
                                        />

                                        {index === 0 && (
                                            <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-md bg-white/95 px-2.5 py-1.5 text-xs font-medium text-slate-800 shadow-sm">
                                                <Star
                                                    size={13}
                                                    className="fill-amber-400 text-amber-500"
                                                />
                                                Cover image
                                            </span>
                                        )}

                                        {canEdit && (
                                            <button
                                                type="button"
                                                disabled={isBusy}
                                                draggable={!isBusy}
                                                aria-label={`Drag image ${index + 1} to reorder`}
                                                title="Drag to reorder"
                                                onDragStart={(event) => {
                                                    draggedImage.current =
                                                        image.id;

                                                    event.dataTransfer.effectAllowed =
                                                        "move";

                                                    event.dataTransfer.setData(
                                                        "text/plain",
                                                        image.id
                                                    );
                                                }}
                                                onDragEnd={() => {
                                                    draggedImage.current =
                                                        null;
                                                }}
                                                className="absolute right-3 top-3 cursor-grab rounded-md bg-white/95 p-1.5 text-slate-600 shadow-sm active:cursor-grabbing disabled:opacity-40"
                                            >
                                                <GripVertical size={18} />
                                            </button>
                                        )}
                                    </div>

                                    <div className="space-y-3 p-4">
                                        <div className="flex items-center justify-between gap-2">
                                            <p className="text-sm font-medium text-slate-800">
                                                Image {index + 1}
                                            </p>

                                            <span className="rounded bg-slate-100 px-2 py-1 text-[10px] font-medium text-slate-500">
                                                WEBP
                                            </span>
                                        </div>

                                        <p className="text-xs text-slate-500">
                                            {image.width} × {image.height}
                                            {" · "}
                                            {formatFileSize(image.size_bytes)}
                                        </p>

                                        <div>
                                            <label
                                                htmlFor={`alt-${image.id}`}
                                                className="mb-1.5 block text-xs font-medium text-slate-600"
                                            >
                                                Alternative text
                                            </label>

                                            <input
                                                id={`alt-${image.id}`}
                                                type="text"
                                                value={altText}
                                                maxLength={300}
                                                disabled={!canEdit || isBusy}
                                                placeholder="Describe this image..."
                                                onChange={(event) =>
                                                    setAltEdits((previous) => ({
                                                        ...previous,
                                                        [image.id]:
                                                            event.target.value,
                                                    }))
                                                }
                                                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none focus:border-sky-700 disabled:bg-slate-50"
                                            />

                                            {canEdit && (
                                                <button
                                                    type="button"
                                                    disabled={
                                                        isBusy ||
                                                        altText.trim() === image.alt_text
                                                    }
                                                    onClick={() =>
                                                        void saveAltText(image)
                                                    }
                                                    className="mt-2 text-xs font-medium text-sky-800 hover:underline disabled:text-slate-300 disabled:no-underline"
                                                >
                                                    Save description
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {canEdit && (
                                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-3 py-2">
                                            <div className="flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    title="Move up"
                                                    aria-label={`Move image ${index + 1} up`}
                                                    disabled={
                                                        isBusy || index === 0
                                                    }
                                                    className={ICON_BUTTON_CLASS}
                                                    onClick={() =>
                                                        void moveImage(
                                                            image.id,
                                                            index - 1
                                                        )
                                                    }
                                                >
                                                    <ArrowUp size={16} />
                                                </button>

                                                <button
                                                    type="button"
                                                    title="Move down"
                                                    aria-label={`Move image ${index + 1} down`}
                                                    disabled={
                                                        isBusy ||
                                                        index === items.length - 1
                                                    }
                                                    className={ICON_BUTTON_CLASS}
                                                    onClick={() =>
                                                        void moveImage(
                                                            image.id,
                                                            index + 1
                                                        )
                                                    }
                                                >
                                                    <ArrowDown size={16} />
                                                </button>

                                                {index !== 0 && (
                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={() =>
                                                            void moveImage(
                                                                image.id,
                                                                0
                                                            )
                                                        }
                                                        className="ml-1 text-xs font-medium text-sky-800 hover:underline disabled:opacity-40"
                                                    >
                                                        Set cover
                                                    </button>
                                                )}
                                            </div>

                                            <button
                                                type="button"
                                                title="Remove image"
                                                aria-label={`Remove image ${index + 1}`}
                                                disabled={isBusy}
                                                onClick={() =>
                                                    void removeImage(image)
                                                }
                                                className="inline-flex size-8 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                        </div>
                                    )}
                                </article>
                            );
                        })}
                    </div>
                </>
            )}

            {canEdit && <ContinueToNextSection packageId={packageId} active="gallery" canLeave={() => !isBusy} />}
        </main>
    );
}