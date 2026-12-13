jest.mock("@/lib/supabase", () => ({
    supabase: jest.requireActual("@/test-utils/supabase-mock").fakeSupabase,
    chatFunctionUrl: "https://project.test/functions/v1/chat",
    supabaseKey: "publishable-key",
}));

(
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
    jest.requireActual("@/test-utils/supabase-mock").fake.reset();
});
