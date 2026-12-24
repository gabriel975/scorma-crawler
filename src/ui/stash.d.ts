/**
 * Ambient types for stash.js — sibling .d.ts so raid mixins can import app → stash
 * without typechecking the stash UI module (parallel-PR lock).
 */
export function showStash(tab?: string): void;
export function getStashScreen(): any;
export function detachStash(): void;
export function stash(view?: string): void;
export function openStash(view?: string): void;
export function closeStash(): void;
export function refreshStash(): void;
