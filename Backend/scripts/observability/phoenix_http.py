"""Start Phoenix 12.0.0 without its wildcard gRPC listener."""
from contextlib import nullcontext
from importlib.metadata import version
from unittest.mock import patch


def support_cached_graphql() -> None:
    """Support previously downloaded Windows bundles, without editing site-packages."""
    if version("graphql-core") != "3.3.2" or version("strawberry-graphql") != "0.270.1":
        return
    import graphql

    # GraphQL 3.3 renamed ExecutionContext to Executor and changed how it
    # builds resolve info. Use its native executor for Phoenix's default queries.
    with patch.object(graphql, "ExecutionContext", graphql.Executor, create=True):
        from strawberry.schema import schema

    def execute(*args, execution_context_class=None, operation_extensions=None, **kwargs):
        if execution_context_class not in (None, schema.StrawberryGraphQLCoreExecutionContext):
            raise TypeError("Unsupported custom GraphQL execution context")
        return graphql.execute(*args, **kwargs)

    schema.execute = execute

    # GraphQL 3.3 calls coerce_* instead of Strawberry's parse_*/serialize.
    # Preserve the enum instances expected by Phoenix's filter and sort fields.
    from strawberry.schema import schema_converter

    class DashboardEnum(schema_converter.CustomGraphQLEnumType):
        def coerce_input_value(self, value, hide_suggestions=False):
            return self.wrapped_cls(super().coerce_input_value(value, hide_suggestions))

        def coerce_input_literal(self, node, hide_suggestions=False):
            return self.wrapped_cls(super().coerce_input_literal(node, hide_suggestions))

        def coerce_output_value(self, value):
            if isinstance(value, self.wrapped_cls):
                value = value.value
            return super().coerce_output_value(value)

    schema_converter.CustomGraphQLEnumType = DashboardEnum


def session_display_schema(*args, **kwargs):
    """Phoenix 12 renders null root input/output as the literal 'undefined'.

    Label missing historical values at read time, without changing stored
    spans, manufacturing answers or affecting unrelated projects' span types.
    """
    from phoenix.server.api.schema import build_graphql_schema
    from phoenix.server.api.types.MimeType import MimeType
    from phoenix.server.api.types.SpanIOValue import SpanIOValue

    schema = build_graphql_schema(*args, **kwargs)
    fields = schema._schema.get_type("Span").fields

    def fallback(resolve, label):
        async def read(span, info, **params):
            value = await resolve(span, info, **params)
            if value is not None or not info.path.prev or info.path.prev.key != "rootSpan":
                return value
            if await span.name(info) not in ("Intake + RAG", "civic-intake-chat", "civic-intake-asr"):
                return None
            return SpanIOValue(mime_type=MimeType.text, cached_value=label)

        return read

    for key, label in (("input", "Input not recorded"), ("output", "Output not recorded")):
        fields[key].resolve = fallback(fields[key].resolve, label)
    return schema


if __name__ == "__main__":
    if version("arize-phoenix") != "12.0.0":
        raise RuntimeError("Recheck Phoenix listener configuration before upgrading.")
    support_cached_graphql()
    from phoenix.server.app import templates
    from phoenix.server.main import main

    # Starlette 1 removed the legacy (name, context) signature Phoenix 12
    # uses for index.html. Adapt only the dashboard's template instance.
    if version("starlette").startswith("1."):
        render = templates.TemplateResponse

        def render_index(name, context):
            return render(request=context["request"], name=name, context=context)

        templates.TemplateResponse = render_index
    # PHOENIX_HOST controls HTTP only. The app enters GrpcServer as an
    # async context manager even for HTTP-only users; skip that one service.
    with (
        patch("phoenix.server.app.GrpcServer", new=lambda *args, **kwargs: nullcontext()),
        patch("phoenix.server.app.build_graphql_schema", new=session_display_schema),
    ):
        main()
