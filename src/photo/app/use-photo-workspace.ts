import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PhotoProject } from "../contracts/photo-project";
import { addPhotoLayer, createEmptyPhotoProject, setPhotoAspect } from "../core/photo-project";
import { createPhotoAsset } from "../core/photo-media";
import { renderPhotoProjectPng } from "../render/photo-renderer";
import { PhotoProjectStore } from "../storage/photo-store";

export type PhotoSaveState = "idle" | "pending" | "saving" | "saved" | "error";

type ImportPhotosResult = {
  added: number;
  firstLayerId?: string;
  lastLayerId?: string;
  failures: string[];
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "The photo workspace could not complete that action.";
}

export function usePhotoWorkspace() {
  const store = useMemo(() => new PhotoProjectStore(), []);
  const [projects, setProjects] = useState<PhotoProject[]>([]);
  const [project, setProjectState] = useState<PhotoProject | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [saveState, setSaveState] = useState<PhotoSaveState>("idle");
  const [notice, setNotice] = useState<string | null>(null);
  const projectRef = useRef<PhotoProject | null>(null);
  const saveTimer = useRef<number | null>(null);

  const publishProject = useCallback((next: PhotoProject | null) => {
    projectRef.current = next;
    setProjectState(next);
  }, []);

  const refreshProjects = useCallback(async () => {
    const next = await store.list();
    setProjects(next);
  }, [store]);

  const commit = useCallback(async (next: PhotoProject) => {
    publishProject(next);
    setSaveState("saving");
    try {
      await store.save(next);
      setSaveState("saved");
      await refreshProjects();
    } catch (error) {
      setSaveState("error");
      setNotice(errorMessage(error));
    }
  }, [publishProject, refreshProjects, store]);

  const scheduleSave = useCallback((next: PhotoProject) => {
    if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    setSaveState("pending");
    saveTimer.current = window.setTimeout(() => {
      saveTimer.current = null;
      void commit(next);
    }, 700);
  }, [commit]);

  useEffect(() => {
    let cancelled = false;
    void refreshProjects()
      .catch((error: unknown) => {
        if (!cancelled) setNotice(errorMessage(error));
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshProjects]);

  useEffect(() => () => {
    if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
  }, []);

  const updateProject = useCallback((updater: (current: PhotoProject) => PhotoProject) => {
    const current = projectRef.current;
    if (!current) return null;
    const next = updater(current);
    if (next === current) return current;
    publishProject(next);
    scheduleSave(next);
    return next;
  }, [publishProject, scheduleSave]);

  const createProject = useCallback(async (title = "Untitled photo", aspectId = "4:5") => {
    if (saveTimer.current !== null) {
      window.clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    const next = createEmptyPhotoProject({ title, aspectId, now: new Date().toISOString() });
    setNotice(null);
    await commit(next);
    return next;
  }, [commit]);

  const openProject = useCallback(async (projectId: string) => {
    if (saveTimer.current !== null) {
      window.clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    try {
      const next = await store.load(projectId);
      if (!next) {
        setNotice("That photo project is no longer available.");
        return null;
      }
      publishProject(next);
      setSaveState("saved");
      setNotice(null);
      return next;
    } catch (error) {
      setNotice(errorMessage(error));
      return null;
    }
  }, [publishProject, store]);

  const closeProject = useCallback(() => {
    publishProject(null);
    setSaveState("idle");
    setNotice(null);
  }, [publishProject]);

  const deleteProject = useCallback(async (projectId: string) => {
    try {
      await store.remove(projectId);
      if (projectRef.current?.projectId === projectId) publishProject(null);
      await refreshProjects();
      setNotice("Photo project removed from this device.");
    } catch (error) {
      setNotice(errorMessage(error));
    }
  }, [publishProject, refreshProjects, store]);

  const saveNow = useCallback(async () => {
    const current = projectRef.current;
    if (!current) return;
    if (saveTimer.current !== null) {
      window.clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    await commit(current);
  }, [commit]);

  const importPhotos = useCallback(async (files: File[]): Promise<ImportPhotosResult> => {
    const current = projectRef.current;
    if (!current) return { added: 0, failures: ["Open a photo project before importing images."] };
    let next = current;
    const layerIds: string[] = [];
    const failures: string[] = [];
    for (const file of files) {
      try {
        const asset = await createPhotoAsset(file, new Date().toISOString());
        const added = addPhotoLayer(next, asset, new Date().toISOString());
        next = added.project;
        layerIds.push(added.layerId);
      } catch (error) {
        failures.push(errorMessage(error));
      }
    }
    if (layerIds.length > 0) {
      publishProject(next);
      scheduleSave(next);
      setNotice(`${layerIds.length} photo${layerIds.length === 1 ? "" : "s"} added.${failures.length ? ` ${failures[0]}` : ""}`);
    } else if (failures.length > 0) {
      setNotice(failures[0]);
    }
    return {
      added: layerIds.length,
      firstLayerId: layerIds[0],
      lastLayerId: layerIds[layerIds.length - 1],
      failures,
    };
  }, [publishProject, scheduleSave]);

  const changeAspect = useCallback((aspectId: string) => {
    updateProject((current) => setPhotoAspect(current, aspectId, new Date().toISOString()));
  }, [updateProject]);

  const exportPng = useCallback(async () => {
    const current = projectRef.current;
    if (!current) throw new Error("Open a photo project before exporting.");
    return renderPhotoProjectPng(current);
  }, []);

  return {
    projects,
    project,
    isLoading,
    saveState,
    notice,
    setNotice,
    createProject,
    openProject,
    closeProject,
    deleteProject,
    saveNow,
    importPhotos,
    changeAspect,
    updateProject,
    exportPng,
    refreshProjects,
  };
}
