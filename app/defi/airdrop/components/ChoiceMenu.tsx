"use client";

import { useState, useRef, useId, useLayoutEffect, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, type LucideIcon } from "lucide-react";

type Choice<T> = {
    value: T;
    label: string;
    icon?: LucideIcon;
    disabled?: boolean;
    tone?: "green" | "amber" | "red";
    shortLabel?: string;
};

export function ChoiceMenu<T extends string | number>({
    label,
    value,
    options,
    onChange,
}: {
    label: string;
    value: T;
    options: Choice<T>[];
    onChange: (value: T) => void;
}) {
    const id = useId();
    const trigger = useRef<HTMLButtonElement>(null),
        list = useRef<HTMLDivElement>(null);
    const [active, setActive] = useState(-1);
    const open = active >= 0;
    const index = options.findIndex((o) => o.value === value && !o.disabled);
    const current = options[index];
    const enabled = options.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0);
    const search = useRef({ time: 0, query: "" });
    function show() {
        setActive(index < 0 ? (enabled[0] ?? -1) : index);
        search.current.query = "";
    }
    function select(i: number) {
        const option = options[i];
        if (!option || option.disabled) return;
        setActive(-1);
        trigger.current?.focus({ preventScroll: true });
        if (value !== option.value) onChange(option.value);
    }
    function keyDown(e: KeyboardEvent<HTMLButtonElement>) {
        const key = e.key;
        if (key === "Tab") {
            setActive(-1);
            return;
        }
        if (key === "Escape" && open) {
            e.preventDefault();
            e.stopPropagation();
            setActive(-1);
            return;
        }
        if (key === "Enter" || key === " ") {
            e.preventDefault();
            if (open) select(active);
            else show();
            return;
        }
        if (["ArrowDown", "ArrowUp", "Home", "End"].includes(key)) {
            e.preventDefault();
            if (key === "Home") setActive(enabled[0]);
            else if (key === "End") setActive(enabled[enabled.length - 1]);
            else if (!open) show();
            else
                setActive(
                    enabled[
                        (enabled.indexOf(active) + (key === "ArrowDown" ? 1 : -1) + enabled.length) %
                            enabled.length
                    ],
                );
            return;
        }
        if (key.length === 1 && !e.altKey && !e.metaKey && !e.ctrlKey) {
            const time = Date.now();
            const query = (time - search.current.time < 650 ? search.current.query : "") + key.toLowerCase();
            search.current = { time, query };
            const match = enabled.find((i) => options[i].label.toLowerCase().startsWith(query));
            if (match !== undefined) setActive(match);
        }
    }
    useLayoutEffect(() => {
        if (!open) return;
        const button = trigger.current!,
            popup = list.current!;
        const header = document.querySelector(".defi-app-shell__header");
        const bottomNav = document.querySelector(".defi-app-shell__bottom-nav");
        function position() {
            const rect = button.getBoundingClientRect();
            const width = document.documentElement.clientWidth;
            const height = window.innerHeight;
            const top = header?.getBoundingClientRect().bottom ?? 0;
            const bottom = height - (bottomNav?.getBoundingClientRect().height ?? 0);
            if (!rect.width || rect.bottom < top || rect.top > bottom) {
                setActive(-1);
                return;
            }
            const w = Math.min(width - 24, Math.max(192, rect.width));
            const below = bottom - rect.bottom - 18,
                above = rect.top - top - 18;
            popup.style.width = w + "px";
            const up = below < Math.min(324, popup.scrollHeight + 2) && above > below;
            popup.style.maxHeight = Math.min(324, Math.max(0, up ? above : below)) + "px";
            popup.style.left = Math.max(12, Math.min(width - w - 12, rect.left)) + "px";
            popup.style.top = (up ? rect.top - 6 - popup.offsetHeight : rect.bottom + 6) + "px";
        }
        function outside(e: Event) {
            if (!button.contains(e.target as Node) && !popup.contains(e.target as Node)) setActive(-1);
        }
        position();
        const observer = new ResizeObserver(position);
        observer.observe(button);
        window.addEventListener("resize", position);
        window.addEventListener("scroll", position, true);
        document.addEventListener("pointerdown", outside, true);
        document.addEventListener("focusin", outside, true);
        return () => {
            observer.disconnect();
            window.removeEventListener("resize", position);
            window.removeEventListener("scroll", position, true);
            document.removeEventListener("pointerdown", outside, true);
            document.removeEventListener("focusin", outside, true);
        };
    }, [open, options.length]);
    useLayoutEffect(() => {
        const menu = list.current,
            option = menu?.children[active] as HTMLElement | undefined;
        if (!option || !menu) return;
        if (option.offsetTop < menu.scrollTop) menu.scrollTop = option.offsetTop - 6;
        else if (option.offsetTop + option.offsetHeight > menu.scrollTop + menu.clientHeight)
            menu.scrollTop = option.offsetTop + option.offsetHeight - menu.clientHeight + 6;
    }, [active]);
    const Icon = current?.icon;
    return (
        <>
            <button
                type="button"
                role="combobox"
                className="drop-choice"
                ref={trigger}
                aria-label={label}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-controls={open ? id : undefined}
                aria-activedescendant={open ? id + "-" + active : undefined}
                disabled={!enabled.length}
                onKeyDown={keyDown}
                onClick={() => (open ? setActive(-1) : show())}
            >
                {Icon && <Icon aria-hidden size={15} data-tone={current.tone} />}
                <span>{current?.shortLabel || current?.label || label}</span>
                <ChevronDown size={15} aria-hidden />
            </button>
            {open &&
                createPortal(
                    <div
                        className="drop-options"
                        ref={list}
                        id={id}
                        role="listbox"
                        aria-label={label}
                        onMouseDown={(e) => e.preventDefault()}
                    >
                        {options.map(({ label: text, value: v, icon: ItemIcon, disabled, tone }, i) => (
                            <div
                                key={v}
                                id={id + "-" + i}
                                role="option"
                                aria-selected={v === value}
                                aria-disabled={!!disabled}
                                data-active={i === active}
                                onPointerMove={(e) => {
                                    if (!disabled && e.pointerType === "mouse") setActive(i);
                                }}
                                onClick={() => select(i)}
                            >
                                {ItemIcon && <ItemIcon aria-hidden size={17} data-tone={tone} />}
                                <span>{text}</span>
                                {v === value && <Check size={17} aria-hidden />}
                            </div>
                        ))}
                    </div>,
                    trigger.current!.closest(".defi-airdrop-page") || document.body,
                )}
        </>
    );
}
