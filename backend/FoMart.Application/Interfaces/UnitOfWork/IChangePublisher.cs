namespace FoMart.Application.Interfaces.UnitOfWork;

public interface IChangePublisher
{
    void Publish(bool stock, bool sales);
}
