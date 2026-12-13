import { createStreamEventReader } from "@/lib/chat-stream";

describe("createStreamEventReader", () => {
    it("reads complete events from one chunk", () => {
        const read = createStreamEventReader();

        expect(
            read(
                'data: {"type":"delta","text":"Xin "}\n\n' +
                    'data: {"type":"restart"}\n\n',
            ),
        ).toEqual([{ type: "delta", text: "Xin " }, { type: "restart" }]);
    });

    it("keeps an unfinished event until the rest arrives", () => {
        const read = createStreamEventReader();

        expect(read('data: {"type":"del')).toEqual([]);
        expect(read('ta","text":"chào"}\n')).toEqual([]);
        expect(read("\n")).toEqual([{ type: "delta", text: "chào" }]);
    });

    it("reads the final answer and server errors", () => {
        const read = createStreamEventReader();

        expect(
            read(
                'data: {"type":"done","reply":"Xong","remaining":7,"drafts":[]}\n\n' +
                    'data: {"type":"error","error":"timeout"}\n\n',
            ),
        ).toEqual([
            { type: "done", reply: "Xong", remaining: 7, drafts: [] },
            { type: "error" },
        ]);
    });

    it("skips blocks it does not understand", () => {
        const read = createStreamEventReader();

        expect(
            read(
                ": ping\n\n" +
                    "data: not json\n\n" +
                    'data: {"type":"unknown"}\n\n' +
                    'data: {"type":"delta","text":5}\n\n' +
                    'data: {"type":"done","reply":"Thiếu số lượt"}\n\n' +
                    'data: {"type":"delta","text":"ổn"}\n\n',
            ),
        ).toEqual([{ type: "delta", text: "ổn" }]);
    });
});
